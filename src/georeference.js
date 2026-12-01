function solve3(matrix, vector) {
  const rows = matrix.map((row, index) => [...row, vector[index]]);
  for (let column = 0; column < 3; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < 3; row += 1) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    }
    if (Math.abs(rows[pivot][column]) < 1e-10) return null;
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    const divisor = rows[column][column];
    for (let item = column; item < 4; item += 1) rows[column][item] /= divisor;
    for (let row = 0; row < 3; row += 1) {
      if (row === column) continue;
      const factor = rows[row][column];
      for (let item = column; item < 4; item += 1) {
        rows[row][item] -= factor * rows[column][item];
      }
    }
  }
  return rows.map((row) => row[3]);
}

export function affineTransformation(gcps) {
  if (!Array.isArray(gcps) || gcps.length < 3) return null;
  const xs = gcps.map((gcp) => gcp.resourceCoords[0]);
  const ys = gcps.map((gcp) => gcp.resourceCoords[1]);
  const originX = xs.reduce((sum, value) => sum + value, 0) / xs.length;
  const originY = ys.reduce((sum, value) => sum + value, 0) / ys.length;
  const scaleX = Math.max(...xs.map((value) => Math.abs(value - originX)));
  const scaleY = Math.max(...ys.map((value) => Math.abs(value - originY)));
  if (!(scaleX > 0) || !(scaleY > 0)) return null;
  const matrix = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const longitude = [0, 0, 0];
  const latitude = [0, 0, 0];

  for (const gcp of gcps) {
    const [x, y] = gcp.resourceCoords;
    const [lng, lat] = gcp.geoCoords;
    const row = [(x - originX) / scaleX, (y - originY) / scaleY, 1];
    for (let i = 0; i < 3; i += 1) {
      longitude[i] += row[i] * lng;
      latitude[i] += row[i] * lat;
      for (let j = 0; j < 3; j += 1) matrix[i][j] += row[i] * row[j];
    }
  }

  const lng = solve3(matrix, longitude);
  const lat = solve3(matrix, latitude);
  if (!lng || !lat) return null;
  const denormalize = (coefficients) => [
    coefficients[0] / scaleX,
    coefficients[1] / scaleY,
    coefficients[2] - coefficients[0] * originX / scaleX - coefficients[1] * originY / scaleY,
  ];
  return { longitude: denormalize(lng), latitude: denormalize(lat) };
}

export function affineMapCorners(gcps, width, height) {
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) return null;
  const transformation = affineTransformation(gcps);
  if (!transformation) return null;
  const project = ([x, y]) => [
    transformation.longitude[0] * x + transformation.longitude[1] * y + transformation.longitude[2],
    transformation.latitude[0] * x + transformation.latitude[1] * y + transformation.latitude[2],
  ].map((value) => Number(value.toFixed(12)));
  const coordinates = [[0, 0], [width, 0], [width, height], [0, height]].map(project);
  return coordinates.every(([lng, lat]) =>
    Number.isFinite(lng) && Math.abs(lng) <= 180 &&
    Number.isFinite(lat) && Math.abs(lat) <= 85.051129)
    ? coordinates
    : null;
}

function imageApiRegion(value, width, height) {
  if (!value || value === 'full') return [0, 0, width, height];
  if (value === 'square') {
    const side = Math.min(width, height);
    return [(width - side) / 2, (height - side) / 2, side, side];
  }
  const percentage = value.startsWith('pct:');
  const values = (percentage ? value.slice(4) : value).split(',').map(Number);
  if (values.length !== 4 || !values.every(Number.isFinite)) return null;
  const [x, y, regionWidth, regionHeight] = values;
  return percentage
    ? [x / 100 * width, y / 100 * height, regionWidth / 100 * width, regionHeight / 100 * height]
    : [x, y, regionWidth, regionHeight];
}

function imageApiSize(value, width, height) {
  if (!value || value === 'max' || value === 'full') return [width, height];
  const constrained = value.startsWith('!');
  const cleaned = constrained ? value.slice(1) : value;
  const percent = cleaned.startsWith('pct:');
  if (percent) {
    const factor = Number(cleaned.slice(4)) / 100;
    return Number.isFinite(factor) && factor > 0 ? [width * factor, height * factor] : null;
  }
  const [rawWidth, rawHeight] = cleaned.split(',');
  const requestedWidth = rawWidth ? Number(rawWidth) : null;
  const requestedHeight = rawHeight ? Number(rawHeight) : null;
  if (requestedWidth !== null && (!Number.isFinite(requestedWidth) || requestedWidth <= 0)) return null;
  if (requestedHeight !== null && (!Number.isFinite(requestedHeight) || requestedHeight <= 0)) return null;
  if (requestedWidth && requestedHeight) {
    if (!constrained) return [requestedWidth, requestedHeight];
    const scale = Math.min(requestedWidth / width, requestedHeight / height);
    return [width * scale, height * scale];
  }
  if (requestedWidth) return [requestedWidth, requestedWidth * height / width];
  if (requestedHeight) return [requestedHeight * width / height, requestedHeight];
  return null;
}

export function normalizeImageApiGeoreference(annotation, width, height) {
  const selector = annotation?.target?.selector;
  if (selector?.type !== 'ImageApiSelector' && selector?.type !== 'iiif:ImageApiSelector') return annotation;
  const region = imageApiRegion(selector.region, width, height);
  const regionWidth = region?.[2];
  const regionHeight = region?.[3];
  const size = region ? imageApiSize(selector.size, regionWidth, regionHeight) : null;
  const rotationValue = String(selector.rotation || '0');
  const mirrored = rotationValue.startsWith('!');
  const rotation = Number(mirrored ? rotationValue.slice(1) : rotationValue);
  if (!region || !size || !Number.isFinite(rotation) || rotation < 0 || rotation > 360) return null;

  const [scaledWidth, scaledHeight] = size;
  const radians = rotation * Math.PI / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const outputWidth = Math.abs(scaledWidth * cosine) + Math.abs(scaledHeight * sine);
  const outputHeight = Math.abs(scaledWidth * sine) + Math.abs(scaledHeight * cosine);
  const inverse = ([inputX, inputY]) => {
    const centeredX = inputX - outputWidth / 2;
    const centeredY = inputY - outputHeight / 2;
    let x = cosine * centeredX + sine * centeredY + scaledWidth / 2;
    const y = -sine * centeredX + cosine * centeredY + scaledHeight / 2;
    if (mirrored) x = scaledWidth - x;
    return [
      region[0] + x * regionWidth / scaledWidth,
      region[1] + y * regionHeight / scaledHeight,
    ].map((value) => Number(value.toFixed(12)));
  };
  const converted = structuredClone(annotation);
  converted.body.features = converted.body.features.map((feature) => ({
    ...feature,
    properties: {
      ...feature.properties,
      resourceCoords: inverse(feature.properties.resourceCoords),
    },
  }));
  converted.target.selector = {
    type: 'SvgSelector',
    value: `<svg width="${width}" height="${height}"><polygon points="${region[0]},${region[1]} ${region[0] + regionWidth},${region[1]} ${region[0] + regionWidth},${region[1] + regionHeight} ${region[0]},${region[1] + regionHeight}" /></svg>`,
  };
  return converted;
}

export function normalizeSvgGeoreference(annotation, width, height) {
  const selector = annotation?.target?.selector;
  if (!selector) {
    const converted = structuredClone(annotation);
    converted.target.selector = {
      type: 'SvgSelector',
      value: `<svg width="${width}" height="${height}"><polygon points="0,0 ${width},0 ${width},${height} 0,${height}" /></svg>`,
    };
    return converted;
  }
  if (selector.type !== 'SvgSelector' || /<polygon\b/i.test(selector.value || '')) return annotation;
  const rect = String(selector.value).match(/<rect\b([^>]*)>/i);
  if (!rect) return annotation;
  const attribute = (name, fallback) => {
    const match = rect[1].match(new RegExp(`\\b${name}\\s*=\\s*["']([\\d.+-]+)["']`));
    const value = match ? Number(match[1]) : fallback;
    return Number.isFinite(value) ? value : null;
  };
  const x = attribute('x', 0);
  const y = attribute('y', 0);
  const rectWidth = attribute('width', 0);
  const rectHeight = attribute('height', 0);
  if (![x, y, rectWidth, rectHeight].every(Number.isFinite) || rectWidth <= 0 || rectHeight <= 0) return null;
  const converted = structuredClone(annotation);
  converted.target.selector = {
    type: 'SvgSelector',
    value: `<svg width="${width}" height="${height}"><polygon points="${x},${y} ${x + rectWidth},${y} ${x + rectWidth},${y + rectHeight} ${x},${y + rectHeight}" /></svg>`,
  };
  return converted;
}

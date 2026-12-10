(function (wp) {
  'use strict';
  var el = wp.element.createElement;
  var Fragment = wp.element.Fragment;
  var InspectorControls = wp.blockEditor.InspectorControls;
  var useBlockProps = wp.blockEditor.useBlockProps;
  var PanelBody = wp.components.PanelBody;
  var TextControl = wp.components.TextControl;
  var SelectControl = wp.components.SelectControl;
  var ToggleControl = wp.components.ToggleControl;
  var NumberControl = wp.components.__experimentalNumberControl || wp.components.NumberControl;

  wp.blocks.registerBlockType('iiif-viewer/viewer', {
    title: 'IIIF Viewer',
    description: 'Embed IIIF Presentation 2, 3 and 4, Content State, annotations, maps, A/V, timelines, and 3D models.',
    icon: 'format-image',
    category: 'embed',
    keywords: ['iiif', 'manifest', 'museum', 'archive', 'viewer'],
    supports: { align: ['wide', 'full'], html: false },
    attributes: {
      manifest: { type: 'string', default: '' },
      contentState: { type: 'string', default: '' },
      theme: { type: 'string', default: 'dark' },
      locale: { type: 'string', default: 'auto' },
      height: { type: 'string', default: '680px' },
      initialCanvas: { type: 'number', default: 0 },
      showSidebar: { type: 'boolean', default: true },
      showUrlInput: { type: 'boolean', default: true },
      allowManifestDrop: { type: 'boolean', default: true },
      showLocaleToggle: { type: 'boolean', default: true },
      title: { type: 'string', default: 'IIIF Viewer' },
    },
    edit: function (props) {
      var a = props.attributes;
      var set = props.setAttributes;
      var blockProps = useBlockProps({ className: 'iiif-viewer-wp-editor-card' });
      return el(Fragment, null,
        el(InspectorControls, null,
          el(PanelBody, { title: 'IIIF resource', initialOpen: true },
            el(TextControl, {
              label: 'Manifest or Collection URL',
              value: a.manifest,
              placeholder: 'https://example.org/iiif/manifest.json',
              onChange: function (value) { set({ manifest: value }); },
            }),
            el(TextControl, {
              label: 'IIIF Content State URL',
              value: a.contentState,
              help: 'Optional. Takes precedence over the Manifest URL.',
              onChange: function (value) { set({ contentState: value }); },
            }),
            NumberControl && el(NumberControl, {
              label: 'Initial Canvas',
              value: a.initialCanvas,
              min: 0,
              onChange: function (value) { set({ initialCanvas: Number(value) || 0 }); },
            })
          ),
          el(PanelBody, { title: 'Appearance and controls', initialOpen: false },
            el(SelectControl, {
              label: 'Theme', value: a.theme,
              options: [{ label: 'Dark', value: 'dark' }, { label: 'Light', value: 'light' }],
              onChange: function (value) { set({ theme: value }); },
            }),
            el(TextControl, {
              label: 'Locale', value: a.locale,
              help: 'auto, en, fr, de, es, it, cy, ar, nl, pt, el, or ja.',
              onChange: function (value) { set({ locale: value }); },
            }),
            el(TextControl, {
              label: 'Viewer height', value: a.height,
              onChange: function (value) { set({ height: value }); },
            }),
            el(TextControl, {
              label: 'Iframe title', value: a.title,
              onChange: function (value) { set({ title: value }); },
            }),
            el(ToggleControl, {
              label: 'Open Info sidebar',
              checked: a.showSidebar,
              onChange: function (value) { set({ showSidebar: value }); },
            }),
            el(ToggleControl, {
              label: 'Show URL input',
              checked: a.showUrlInput,
              onChange: function (value) { set({ showUrlInput: value }); },
            }),
            el(ToggleControl, {
              label: 'Allow manifest drops',
              checked: a.allowManifestDrop,
              onChange: function (value) { set({ allowManifestDrop: value }); },
            }),
            el(ToggleControl, {
              label: 'Show locale selector',
              checked: a.showLocaleToggle,
              onChange: function (value) { set({ showLocaleToggle: value }); },
            })
          )
        ),
        el('div', blockProps,
          el('div', { className: 'iiif-viewer-wp-editor-header' },
            el('strong', null, a.title || 'IIIF Viewer'),
            el('span', null, 'Responsive iframe')
          ),
          el('p', null, a.contentState || a.manifest || 'Hosted demo/default manifest'),
          el('div', { className: 'iiif-viewer-wp-editor-meta' },
            el('span', null, 'Theme: ' + a.theme),
            el('span', null, 'Locale: ' + a.locale),
            el('span', null, 'Height: ' + a.height),
            el('span', null, 'Canvas: ' + a.initialCanvas)
          ),
          el('small', null, 'Preview the post or page to interact with the viewer.')
        )
      );
    },
    save: function () { return null; },
  });
})(window.wp);

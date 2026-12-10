<?php
/**
 * Plugin Name: IIIF Viewer for WordPress
 * Plugin URI:  https://github.com/MicroPasts/iiif-viewer
 * Description: Embed the MicroPasts IIIF Viewer in WordPress using a Gutenberg block or [iiif_viewer] shortcode.
 * Version: 1.0.0
 * Requires at least: 6.2
 * Requires PHP: 7.4
 * Author: Daniel Pett
 * Author URI: https://micropasts.org/
 * License: MPL-2.0
 * Text Domain: iiif-viewer-wp
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class IIIF_Viewer_WP {
	const VERSION = '1.0.0';
	const OPTION_KEY = 'iiif_viewer_wp_settings';

	public static function init(): void {
		add_action( 'init', array( __CLASS__, 'register' ) );
		add_action( 'admin_menu', array( __CLASS__, 'register_settings_page' ) );
		add_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
	}

	private static function defaults(): array {
		return array(
			'base_url' => 'https://micropasts.github.io/iiif-viewer/',
			'theme' => 'dark',
			'locale' => 'auto',
			'height' => '680px',
		);
	}

	public static function settings(): array {
		$saved = get_option( self::OPTION_KEY, array() );
		return wp_parse_args( is_array( $saved ) ? $saved : array(), self::defaults() );
	}

	public static function register(): void {
		add_shortcode( 'iiif_viewer', array( __CLASS__, 'shortcode' ) );
		$url = plugin_dir_url( __FILE__ );
		wp_register_script(
			'iiif-viewer-wp-block',
			$url . 'assets/block.js',
			array( 'wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-i18n' ),
			self::VERSION,
			true
		);
		wp_register_style( 'iiif-viewer-wp-editor', $url . 'assets/editor.css', array( 'wp-edit-blocks' ), self::VERSION );
		$settings = self::settings();

		register_block_type(
			'iiif-viewer/viewer',
			array(
				'api_version' => 2,
				'editor_script' => 'iiif-viewer-wp-block',
				'editor_style' => 'iiif-viewer-wp-editor',
				'render_callback' => array( __CLASS__, 'render' ),
				'attributes' => array(
					'manifest' => array( 'type' => 'string', 'default' => '' ),
					'contentState' => array( 'type' => 'string', 'default' => '' ),
					'theme' => array( 'type' => 'string', 'default' => $settings['theme'] ),
					'locale' => array( 'type' => 'string', 'default' => $settings['locale'] ),
					'height' => array( 'type' => 'string', 'default' => $settings['height'] ),
					'initialCanvas' => array( 'type' => 'number', 'default' => 0 ),
					'showSidebar' => array( 'type' => 'boolean', 'default' => true ),
					'showUrlInput' => array( 'type' => 'boolean', 'default' => true ),
					'allowManifestDrop' => array( 'type' => 'boolean', 'default' => true ),
					'showLocaleToggle' => array( 'type' => 'boolean', 'default' => true ),
					'title' => array( 'type' => 'string', 'default' => 'IIIF Viewer' ),
					'align' => array( 'type' => 'string', 'default' => 'wide' ),
				),
				'supports' => array( 'align' => array( 'wide', 'full' ), 'html' => false ),
			)
		);
	}

	public static function shortcode( $attributes ): string {
		$settings = self::settings();
		$atts = shortcode_atts(
			array(
				'manifest' => '',
				'url' => '',
				'content_state' => '',
				'base_url' => $settings['base_url'],
				'theme' => $settings['theme'],
				'locale' => $settings['locale'],
				'height' => $settings['height'],
				'initial_canvas' => '0',
				'show_sidebar' => 'true',
				'show_url_input' => 'true',
				'allow_manifest_drop' => 'true',
				'show_locale_toggle' => 'true',
				'title' => 'IIIF Viewer',
				'class' => '',
			),
			is_array( $attributes ) ? $attributes : array(),
			'iiif_viewer'
		);
		return self::render(
			array(
				'manifest' => $atts['manifest'] ?: $atts['url'],
				'contentState' => $atts['content_state'],
				'baseUrl' => $atts['base_url'],
				'theme' => $atts['theme'],
				'locale' => $atts['locale'],
				'height' => $atts['height'],
				'initialCanvas' => (int) $atts['initial_canvas'],
				'showSidebar' => self::bool( $atts['show_sidebar'], true ),
				'showUrlInput' => self::bool( $atts['show_url_input'], true ),
				'allowManifestDrop' => self::bool( $atts['allow_manifest_drop'], true ),
				'showLocaleToggle' => self::bool( $atts['show_locale_toggle'], true ),
				'title' => $atts['title'],
				'className' => $atts['class'],
			)
		);
	}

	public static function render( array $attrs ): string {
		$settings = self::settings();
		$base = esc_url_raw( (string) ( $attrs['baseUrl'] ?? $settings['base_url'] ) );
		$query = array();
		$manifest = esc_url_raw( trim( (string) ( $attrs['manifest'] ?? '' ) ) );
		$content_state = esc_url_raw( trim( (string) ( $attrs['contentState'] ?? '' ) ) );
		if ( '' !== $content_state ) {
			$query['iiif-content'] = $content_state;
		} elseif ( '' !== $manifest ) {
			$query['iiif_manifest'] = $manifest;
		}
		$query['theme'] = in_array( $attrs['theme'] ?? '', array( 'light', 'dark' ), true ) ? $attrs['theme'] : $settings['theme'];
		$query['locale'] = preg_match( '/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/', (string) ( $attrs['locale'] ?? '' ) )
			? (string) $attrs['locale'] : 'auto';
		$query['initialCanvas'] = max( 0, (int) ( $attrs['initialCanvas'] ?? 0 ) );
		$query['showSidebar'] = ! empty( $attrs['showSidebar'] ) ? '1' : '0';
		$query['showUrlInput'] = ! empty( $attrs['showUrlInput'] ) ? '1' : '0';
		$query['allowManifestDrop'] = ! empty( $attrs['allowManifestDrop'] ) ? '1' : '0';
		$query['showLocaleToggle'] = ! empty( $attrs['showLocaleToggle'] ) ? '1' : '0';

		$classes = array( 'iiif-viewer-wp-embed' );
		if ( ! empty( $attrs['align'] ) && in_array( $attrs['align'], array( 'wide', 'full' ), true ) ) {
			$classes[] = 'align' . sanitize_html_class( $attrs['align'] );
		}
		foreach ( preg_split( '/\s+/', (string) ( $attrs['className'] ?? '' ) ) as $class ) {
			if ( $class && sanitize_html_class( $class ) ) {
				$classes[] = sanitize_html_class( $class );
			}
		}

		$height = self::css_length( (string) ( $attrs['height'] ?? $settings['height'] ), '680px' );
		$title = sanitize_text_field( (string) ( $attrs['title'] ?? 'IIIF Viewer' ) );
		return sprintf(
			'<div class="%1$s" style="width:100%%;margin:1.5rem 0;"><iframe src="%2$s" title="%3$s" style="width:100%%;height:%4$s;min-height:540px;border:0;border-radius:12px;display:block" loading="lazy" allow="fullscreen;clipboard-write"></iframe></div>',
			esc_attr( implode( ' ', array_unique( $classes ) ) ),
			esc_url( add_query_arg( $query, trailingslashit( $base ) ) ),
			esc_attr( $title ),
			esc_attr( $height )
		);
	}

	private static function bool( $value, bool $default ): bool {
		return in_array( strtolower( (string) $value ), array( '1', 'true', 'yes', 'on' ), true )
			? true
			: ( in_array( strtolower( (string) $value ), array( '0', 'false', 'no', 'off' ), true ) ? false : $default );
	}

	private static function css_length( string $value, string $fallback ): string {
		return preg_match( '/^(?:\d+(?:\.\d+)?)(?:px|vh|vw|rem|em|%)$/', $value ) ? $value : $fallback;
	}

	public static function register_settings_page(): void {
		add_options_page( 'IIIF Viewer Settings', 'IIIF Viewer', 'manage_options', 'iiif-viewer-wp', array( __CLASS__, 'settings_page' ) );
	}

	public static function register_settings(): void {
		register_setting( 'iiif_viewer_wp_group', self::OPTION_KEY, array(
			'type' => 'array',
			'sanitize_callback' => array( __CLASS__, 'sanitize_settings' ),
		) );
	}

	public static function sanitize_settings( $input ): array {
		$input = is_array( $input ) ? $input : array();
		return array(
			'base_url' => esc_url_raw( trim( (string) ( $input['base_url'] ?? '' ) ) ) ?: self::defaults()['base_url'],
			'theme' => ( $input['theme'] ?? '' ) === 'light' ? 'light' : 'dark',
			'locale' => sanitize_text_field( (string) ( $input['locale'] ?? 'auto' ) ),
			'height' => self::css_length( (string) ( $input['height'] ?? '' ), '680px' ),
		);
	}

	public static function settings_page(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$settings = self::settings();
		?>
		<div class="wrap">
			<h1><?php esc_html_e( 'IIIF Viewer Settings', 'iiif-viewer-wp' ); ?></h1>
			<form method="post" action="options.php">
				<?php settings_fields( 'iiif_viewer_wp_group' ); ?>
				<table class="form-table" role="presentation">
					<tr><th><label for="iiif_base_url">Hosted viewer base URL</label></th><td><input id="iiif_base_url" class="regular-text code" type="url" name="<?php echo esc_attr( self::OPTION_KEY ); ?>[base_url]" value="<?php echo esc_url( $settings['base_url'] ); ?>"></td></tr>
					<tr><th><label for="iiif_theme">Default theme</label></th><td><select id="iiif_theme" name="<?php echo esc_attr( self::OPTION_KEY ); ?>[theme]"><option value="dark" <?php selected( $settings['theme'], 'dark' ); ?>>Dark</option><option value="light" <?php selected( $settings['theme'], 'light' ); ?>>Light</option></select></td></tr>
					<tr><th><label for="iiif_locale">Default locale</label></th><td><input id="iiif_locale" class="regular-text" name="<?php echo esc_attr( self::OPTION_KEY ); ?>[locale]" value="<?php echo esc_attr( $settings['locale'] ); ?>"><p class="description">Use auto, en, fr, de, es, it, cy, ar, nl, pt, el, or ja.</p></td></tr>
					<tr><th><label for="iiif_height">Default height</label></th><td><input id="iiif_height" class="regular-text" name="<?php echo esc_attr( self::OPTION_KEY ); ?>[height]" value="<?php echo esc_attr( $settings['height'] ); ?>"></td></tr>
				</table>
				<?php submit_button(); ?>
			</form>
		</div>
		<?php
	}
}

IIIF_Viewer_WP::init();

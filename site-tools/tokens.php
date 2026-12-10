<?php
/**
 * Reading a site theme's theme.json: a copy of blockstudio-theme's
 * inc/tokens.php (0.15.0), under Bench's namespace, because a site's copy
 * of that file is renamed to the site's namespace. Only the pure readers
 * are used here; tailwind.css is always written by the theme's own
 * scripts/tokens.php, so the two can never disagree about it.
 *
 * @package blockstudio-bench
 */

namespace Bench\Tokens;

if ( 'cli' !== PHP_SAPI ) {
	return;
}

/**
 * Decode a theme.json file. An unreadable or invalid file gives an empty array.
 *
 * @param string $path File path.
 * @return array<mixed>
 */
function read( string $path ): array {
	$json = is_readable( $path ) ? file_get_contents( $path ) : false;
	$data = false === $json ? null : json_decode( $json, true );

	return is_array( $data ) ? $data : [];
}

/**
 * A value at a path under `settings`, or null.
 *
 * @param array<mixed> $theme Decoded theme.json.
 * @param string       ...$path Keys under settings.
 */
function setting( array $theme, string ...$path ): mixed {
	$value = $theme['settings'] ?? null;

	foreach ( $path as $key ) {
		if ( ! is_array( $value ) || ! array_key_exists( $key, $value ) ) {
			return null;
		}

		$value = $value[ $key ];
	}

	return $value;
}

/**
 * A preset list (palette, font sizes, spacing sizes, shadows, font families)
 * as slug => value, in theme.json order.
 *
 * @param array<mixed> $theme     Decoded theme.json.
 * @param string       $value_key Key holding the value: `color`, `size`, `shadow`, `fontFamily`.
 * @param string       ...$path   Keys under settings.
 * @return array<string, string>
 */
function presets( array $theme, string $value_key, string ...$path ): array {
	$list = setting( $theme, ...$path );
	$out  = [];

	foreach ( is_array( $list ) ? $list : [] as $preset ) {
		if ( is_array( $preset ) && is_string( $preset['slug'] ?? null ) && is_string( $preset[ $value_key ] ?? null ) ) {
			$out[ $preset['slug'] ] = $preset[ $value_key ];
		}
	}

	return $out;
}

/**
 * Preset names as slug => name, for labels.
 *
 * @param array<mixed> $theme   Decoded theme.json.
 * @param string       ...$path Keys under settings.
 * @return array<string, string>
 */
function names( array $theme, string ...$path ): array {
	return presets( $theme, 'name', ...$path );
}

/**
 * A flat string map under settings (`custom.radius`, `custom.breakpoint`,
 * `custom.dark`).
 *
 * @param array<mixed> $theme   Decoded theme.json.
 * @param string       ...$path Keys under settings.
 * @return array<string, string>
 */
function map( array $theme, string ...$path ): array {
	$value = setting( $theme, ...$path );
	$out   = [];

	foreach ( is_array( $value ) ? $value : [] as $key => $item ) {
		if ( is_string( $item ) ) {
			$out[ (string) $key ] = $item;
		}
	}

	return $out;
}

/**
 * Slug => value.
 *
 * @param array<mixed> $theme Decoded theme.json.
 * @return array<string, string>
 */
function palette( array $theme ): array {
	return presets( $theme, 'color', 'color', 'palette' );
}

/**
 * Slug => value.
 *
 * @param array<mixed> $theme Decoded theme.json.
 * @return array<string, string>
 */
function font_families( array $theme ): array {
	return presets( $theme, 'fontFamily', 'typography', 'fontFamilies' );
}

/**
 * Slug => value.
 *
 * @param array<mixed> $theme Decoded theme.json.
 * @return array<string, string>
 */
function font_sizes( array $theme ): array {
	return presets( $theme, 'size', 'typography', 'fontSizes' );
}

/**
 * Slug => value.
 *
 * @param array<mixed> $theme Decoded theme.json.
 * @return array<string, string>
 */
function spacing( array $theme ): array {
	return presets( $theme, 'size', 'spacing', 'spacingSizes' );
}

/**
 * Slug => value.
 *
 * @param array<mixed> $theme Decoded theme.json.
 * @return array<string, string>
 */
function shadows( array $theme ): array {
	return presets( $theme, 'shadow', 'shadow', 'presets' );
}

/**
 * Slug => value.
 *
 * @param array<mixed> $theme Decoded theme.json.
 * @return array<string, string>
 */
function radii( array $theme ): array {
	return map( $theme, 'custom', 'radius' );
}

/**
 * Breakpoints, smallest first.
 *
 * @param array<mixed> $theme Decoded theme.json.
 * @return array<string, string>
 */
function breakpoints( array $theme ): array {
	$breakpoints = map( $theme, 'custom', 'breakpoint' );
	uasort( $breakpoints, static fn ( string $a, string $b ): int => (float) $a <=> (float) $b );

	return $breakpoints;
}

/**
 * The dark palette, slug => colour. Empty for a light-only site.
 *
 * @param array<mixed> $theme Decoded theme.json.
 * @return array<string, string>
 */
function dark_palette( array $theme ): array {
	return map( $theme, 'custom', 'dark' );
}

/**
 * How the site uses its palettes: `light-dark` (light, with a switch to
 * dark), `light` (no dark palette) or `dark` (always dark on screen, no
 * switch). From `custom.scheme`, which design.json sets.
 *
 * @param array<mixed> $theme Decoded theme.json.
 */
function scheme( array $theme ): string {
	$scheme = setting( $theme, 'custom', 'scheme' );

	if ( [] === dark_palette( $theme ) ) {
		return 'light';
	}

	return 'dark' === $scheme ? 'dark' : 'light-dark';
}

/**
 * Self-hosted font files: theme-relative path and style.
 *
 * @param array<mixed> $theme Decoded theme.json.
 * @return list<array{path: string, style: string}>
 */
function font_files( array $theme ): array {
	$families = setting( $theme, 'typography', 'fontFamilies' );
	$out      = [];

	foreach ( is_array( $families ) ? $families : [] as $family ) {
		$faces = is_array( $family ) ? ( $family['fontFace'] ?? null ) : null;

		foreach ( is_array( $faces ) ? $faces : [] as $face ) {
			$src   = is_array( $face ) ? ( $face['src'] ?? null ) : null;
			$first = is_array( $src ) ? ( $src[0] ?? null ) : $src;
			$style = is_array( $face ) && is_string( $face['fontStyle'] ?? null ) ? $face['fontStyle'] : 'normal';

			if ( is_string( $first ) && str_starts_with( $first, 'file:./' ) ) {
				$out[] = [
					'path'  => substr( $first, strlen( 'file:./' ) ),
					'style' => $style,
				];
			}
		}
	}

	return $out;
}

/**
 * WordPress's CSS custom property name for a slug.
 *
 * WordPress kebab-cases preset slugs (`_wp_to_kebab_case()`), so `2xl`
 * becomes `2-xl` in `--wp--preset--spacing--2-xl`. scripts/check.php keeps
 * slugs in the form that survives unchanged, so a slug, its utility and its
 * custom property always read the same.
 *
 * @param string $slug Slug.
 */
function kebab( string $slug ): string {
	$slug = (string) preg_replace( '/(?<=[a-z])(?=[A-Z0-9])|(?<=[0-9])(?=[a-zA-Z])/', '-', $slug );

	return strtolower( (string) preg_replace( '/[^A-Za-z0-9]+/', '-', $slug ) );
}

/**
 * The Tailwind `@theme` block: every utility token, pointing at WordPress's
 * own custom properties.
 *
 * `bg-primary` compiles to `var(--wp--preset--color--primary)`, so the
 * utilities, theme.json styles, core blocks and the Site Editor's pickers
 * read one value, and the dark scheme switches them all by overriding those
 * properties. Tailwind's own colours, text sizes, radii, shadows and
 * breakpoints are cleared, so `bg-red-500` or `text-4xl` produce nothing.
 * The numeric spacing scale (`p-4`) stays for one-off layout; named steps
 * (`gap-m`, `py-xl`) are theme.json's spacing sizes.
 *
 * @param array<mixed> $theme Decoded theme.json.
 */
function tailwind_theme( array $theme ): string {
	$lines = [
		'--color-*: initial;',
		'--text-*: initial;',
		'--breakpoint-*: initial;',
		'--radius-*: initial;',
		'--shadow-*: initial;',
		'--container-content: var(--wp--style--global--content-size);',
		'--container-wide: var(--wp--style--global--wide-size);',
	];

	$groups = [
		'color'   => [ 'color', palette( $theme ) ],
		// Added, not cleared: clearing `--font-*` would also clear font weights.
		'font'    => [ 'font-family', font_families( $theme ) ],
		'text'    => [ 'font-size', font_sizes( $theme ) ],
		'spacing' => [ 'spacing', spacing( $theme ) ],
		'shadow'  => [ 'shadow', shadows( $theme ) ],
	];

	foreach ( $groups as $prefix => [ $preset, $values ] ) {
		foreach ( array_keys( $values ) as $slug ) {
			$lines[] = sprintf( '--%1$s-%2$s: var(--wp--preset--%3$s--%2$s);', $prefix, kebab( $slug ), $preset );
		}
	}

	foreach ( array_keys( radii( $theme ) ) as $name ) {
		$lines[] = sprintf( '--radius-%1$s: var(--wp--custom--radius--%1$s);', kebab( $name ) );
	}

	// Media queries cannot read custom properties: breakpoints are literals.
	foreach ( breakpoints( $theme ) as $name => $value ) {
		$lines[] = sprintf( '--breakpoint-%s: %s;', kebab( $name ), $value );
	}

	return "@theme inline {\n\t" . implode( "\n\t", $lines ) . "\n}\n";
}

/**
 * Relative luminance of a #rgb or #rrggbb colour, or null if it is not one.
 *
 * @param string $hex Colour.
 */
function luminance( string $hex ): ?float {
	$hex = ltrim( trim( $hex ), '#' );

	if ( 3 === strlen( $hex ) ) {
		$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
	}

	if ( 1 !== preg_match( '/^[0-9a-f]{6}$/i', $hex ) ) {
		return null;
	}

	$channels = array_map(
		static function ( string $pair ): float {
			$c = hexdec( $pair ) / 255;
			return $c <= 0.04045 ? $c / 12.92 : ( ( $c + 0.055 ) / 1.055 ) ** 2.4;
		},
		str_split( $hex, 2 )
	);

	return 0.2126 * $channels[0] + 0.7152 * $channels[1] + 0.0722 * $channels[2];
}

/**
 * WCAG 2 contrast ratio between two colours (1 to 21), or null if either is not hex.
 *
 * @param string $a First colour.
 * @param string $b Second colour.
 */
function contrast( string $a, string $b ): ?float {
	$la = luminance( $a );
	$lb = luminance( $b );

	if ( null === $la || null === $lb ) {
		return null;
	}

	return ( max( $la, $lb ) + 0.05 ) / ( min( $la, $lb ) + 0.05 );
}

/**
 * Every pair in theme.json's `custom.contrast`, checked in both schemes.
 *
 * The stylebook shows this table and scripts/check.php fails the build on
 * it, so both read the same maths and the same pairs. A pair that is not
 * [text, background, ratio] is left out here; scripts/check.php fails on it.
 *
 * @param array<mixed> $theme Decoded theme.json.
 * @return list<array{scheme: string, fg: string, bg: string, min: float, ratio: float|null, ok: bool}>
 */
function contrast_report( array $theme ): array {
	$light   = palette( $theme );
	$dark    = dark_palette( $theme );
	$schemes = [ 'light' => $light ];

	if ( [] !== $dark ) {
		$schemes['dark'] = array_merge( $light, $dark );
	}

	$pairs  = setting( $theme, 'custom', 'contrast' );
	$report = [];

	foreach ( is_array( $pairs ) ? $pairs : [] as $pair ) {
		if ( ! is_array( $pair ) || ! is_string( $pair[0] ?? null ) || ! is_string( $pair[1] ?? null ) || ! is_numeric( $pair[2] ?? null ) ) {
			continue;
		}

		[ $fg, $bg, $min ] = [ $pair[0], $pair[1], (float) $pair[2] ];

		foreach ( $schemes as $scheme => $colors ) {
			$ratio    = isset( $colors[ $fg ], $colors[ $bg ] ) ? contrast( $colors[ $fg ], $colors[ $bg ] ) : null;
			$report[] = [
				'scheme' => $scheme,
				'fg'     => $fg,
				'bg'     => $bg,
				'min'    => $min,
				'ratio'  => $ratio,
				'ok'     => null !== $ratio && $ratio >= $min,
			];
		}
	}

	return $report;
}

/**
 * The whole of tailwind.css: a header and the `@theme` block.
 *
 * @param array<mixed> $theme Decoded theme.json.
 */
function stylesheet( array $theme ): string {
	return "/*\n * Generated from theme.json by scripts/tokens.php (`composer tokens`).\n * Do not edit: change theme.json and run it again. inc/tailwind.php feeds\n * this to Blockstudio's Tailwind compiler.\n */\n" . tailwind_theme( $theme );
}

<?php
/**
 * PHPUnit bootstrap for the site tools: the pure files under test. The
 * tests that need a theme read BENCH_THEME (a blockstudio-theme checkout).
 *
 * @package blockstudio-bench
 */

require dirname( __DIR__ ) . '/vendor/autoload.php';
require dirname( __DIR__ ) . '/tokens.php';
require dirname( __DIR__ ) . '/lib.php';

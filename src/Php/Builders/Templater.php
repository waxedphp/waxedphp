<?php
namespace Waxedphp\Waxedphp\Php\Builders;

use Waxedphp\Waxedphp\Php\Config;
use Waxedphp\Waxedphp\Waxed;

class Templater {

/*
npm install --save-dev terser
*/

  private ?Config $config = null;

  public function __construct() {
    $this->config = new Config();
  }

  public function compile(string $skin) {
    $skin = $this->ensureAsciiWord($skin);
    $cfg = $this->config->getConfig();
    $skindir = $cfg['design_path'] . $skin;
    if (!is_dir($skindir)) die();
    $script = $cfg['vendor_path'] . '/waxedphp/waxedphp/pkg/templaters/mark2/precompile.js';
    if (!is_file($script)) die();
    if (!is_executable($script)) die();
    $cmd = $script . ' -m "' . $skindir . '"';
    echo $cmd;
    exec($cmd, $re);
    print_r($re);
  }

  private function ensureAsciiWord(mixed $value): string {
      if (!is_string($value) || preg_match('/\A[a-zA-Z0-9]+\z/', $value) !== 1) {
          throw new InvalidArgumentException('Expected a single word containing only a-z, A-Z, 0-9.');
      }

      return $value;
  }

}

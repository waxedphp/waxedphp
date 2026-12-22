<?php
namespace Waxedphp\Waxedphp\Php;

class Image {

  protected ?string $root = null;

  /**
   * Allowed image extensions mapped to their Content-Type.
   */
  protected const ALLOWED_TYPES = [
    'jpg'  => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'png'  => 'image/png',
    'gif'  => 'image/gif',
    'webp' => 'image/webp',
    'svg'  => 'image/svg+xml',
    'bmp'  => 'image/bmp',
    'ico'  => 'image/x-icon',
    'avif' => 'image/avif',
  ];

  public function setRoot(string $dir): object {
    $r = realpath($dir);
    $this->root = ($r !== false) ? $r : null;
    return $this;
  }

  /**
   * Is $path contained within $baseDir? Canonical compare with a
   * directory-separator boundary.
   */
  protected function isInside(string $path, string $baseDir): bool {
    $base = realpath($baseDir);
    if ($base === false) return false;
    $pp = realpath($path);
    if ($pp === false) return false;
    return ($pp === $base) || strpos($pp, $base . DIRECTORY_SEPARATOR) === 0;
  }

  function get($path, $mime = null) {
    // 1. A root must be configured, and $path must resolve inside it.
    if ($this->root === null || !$this->isInside($path, $this->root)) {
      header('HTTP/1.1 403 Forbidden');
      die('forbidden');
    }
    // 2. Extension must be a known image type (case-insensitive).
    $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
    if (!isset(self::ALLOWED_TYPES[$ext])) {
      header('HTTP/1.1 403 Forbidden');
      die('forbidden');
    }
    // 3. Derive MIME from the extension; never trust a caller-supplied type.
    $mime = self::ALLOWED_TYPES[$ext];

    $path = realpath($path);
    if ($fp = fopen($path, "rb")) {
      header('Content-type: ' . $mime);
      echo file_get_contents($path);
      fclose($fp);
      exit();
    }
    header('HTTP/1.1 404 Not Found');
    die('file not found');
  }

}

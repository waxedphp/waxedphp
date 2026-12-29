<?php

namespace Waxedphp\Waxedphp\Php;


class Video {

  protected ?string $path = null;
  protected array $_headers = [];
  protected array $_errors = [];
  protected ?string $_body = null;
  protected string $_sp = '';
  protected ?string $mime = null;
  protected int $_dbg = 0;

  protected ?string $route = null;
  protected array $aroute = [];
  protected ?string $mode = null;
  protected ?string $fPath = null;

  /**
   * Allowed video extensions mapped to their Content-Type.
   */
  protected const ALLOWED_TYPES = [
    'mp4'  => 'video/mp4',
    'm4v'  => 'video/mp4',
    'webm' => 'video/webm',
    'ogv'  => 'video/ogg',
    'ogg'  => 'video/ogg',
    'mov'  => 'video/quicktime',
    'mkv'  => 'video/x-matroska',
    'avi'  => 'video/x-msvideo',
    'wmv'  => 'video/x-ms-wmv',
    'flv'  => 'video/x-flv',
    'mpeg' => 'video/mpeg',
    'mpg'  => 'video/mpeg',
    'ts'   => 'video/mp2t',
    '3gp'  => 'video/3gpp',
  ];

  public function __construct(){
    $this->_sp = $_SERVER["SERVER_PROTOCOL"] ?? 'HTTP/1.1';
  }

  public function setPath($path, $bRoot = false){
    if ($bRoot) {
      $this->path = $path;
    } else {
      $this->path = getcwd() . DIRECTORY_SEPARATOR . trim($path, DIRECTORY_SEPARATOR);
    };
    return $this;
  }

  public function getPath(){
    return $this->path;
  }

  public function setRoute($route){
    $this->route = $route;
    return $this;
  }

  public function getRoute(){
    return $this->route;
  }

  public function debugOn(){
    $this->_dbg = 1;
    return $this;
  }

  public function dispatch($url){
    $url = str_replace(ltrim($this->route, '/'), '', $url);
    $ext_pos = strrpos($url, '.');
    if ($ext_pos === false) {
      $this->notFound('no extension');
      return $this;
    }
    $uu = substr($url, 0, $ext_pos);
    $ee = substr($url, $ext_pos + 1);

    $uu = explode('/', $uu);

    $this->setRequestedMode($ee)->setRequestedRoute($uu);

    $this->retrieve();
    return $this;
  }

  public function setRequestedMode($mode){
    $this->mode = $mode;
    return $this;
  }

  public function setRequestedRoute($aroute){
    $this->aroute = $aroute;
    return $this;
  }

  /**
   * Is $path contained within $baseDir? Canonical compare with a
   * directory-separator boundary.
   */
  protected function isInside(string $path, string $baseDir): bool {
    return Utils::pathIsFileInsidePath($path, $baseDir);
  }

  private function checkRequestedPath(): bool {
    if ($this->path === null) {
      $this->_errors[] = "Path not configured.";
      return false;
    }
    $p = array_merge([$this->path], $this->aroute);
    $p = implode(DIRECTORY_SEPARATOR, $p);
    $p .= '.' . $this->mode;
    //$pp = realpath($p);
    $pp = Utils::resolvePath($p);

    if ($pp === false || !$this->isInside($pp, $this->path)) {
      $this->_errors[] = "Invalid path.";
      if ($this->_dbg) {
        $this->_errors[] = (string)$pp;
        $this->_errors[] = $p;
      };
      return false;
    };

    $ext = strtolower(pathinfo($pp, PATHINFO_EXTENSION));
    if (!isset(self::ALLOWED_TYPES[$ext])) {
      $this->_errors[] = "Invalid type.";
      if ($this->_dbg) {
        $this->_errors[] = $pp;
      };
      return false;
    }
    // Derive MIME from the extension; never trust a caller-supplied type.
    $this->mime = self::ALLOWED_TYPES[$ext];
    $this->fPath = $pp;
    return true;
  }

  function addHeader($key, $value = '') {
    $this->_headers[$key] = $value;
  }

  function addBody($value) {
    $this->_body .= $value;
  }

  function getHeaders() {
    return $this->_headers;
  }

  function getBody() {
    return $this->_body;
  }

  function getMime(): ?string {
    return $this->mime;
  }

  function flushHeaders() {
    foreach ($this->getHeaders() as $key => $val) {
      if ($val) {
        header($key . ': ' . $val);
      } else {
        header($key);
      }
    };
    return $this;
  }

  function flushBody() {
    echo $this->_body;
    return $this;
  }

  private function notFound(string $debug = '') {
    $this->addHeader($this->_sp . " 404 Not Found");
    if ($this->_dbg && $debug !== '') {
      $this->addHeader("x-debug-message", $debug);
    }
    $this->flushHeaders();
    return $this;
  }

  function retrieve() {
    if (!$this->checkRequestedPath()) {
      $this->notFound($this->_dbg ? implode(' | ', $this->_errors) : 'requested path error');
      return;
    }
    if (!$fp = fopen($this->fPath, "rb")) {
      $this->notFound('file cant be opened');
      return;
    };
    $size = filesize($this->fPath);
    $length = $size;
    $start = 0;
    $end = $size - 1;
    $this->addHeader('Content-type', $this->getMime());
    $this->addHeader('Accept-Ranges', "bytes");
    if (isset($_SERVER['HTTP_RANGE'])) {
      $c_start = $start;
      $c_end = $end;
      list(, $range) = explode('=', $_SERVER['HTTP_RANGE'], 2);
      if (strpos($range, ',') !== false) {
        $this->addHeader($this->_sp . " 416 Requested Range Not Satisfiable");
        $this->addHeader("Content-Range", "bytes $start-$end/$size");
        $this->flushHeaders()->flushBody();
        return;
      };
      //if ($range == '-') { $c_start = $size - (int)substr($range, 1); }
      if (preg_match('/^-(\d+)$/', $range, $m)) {
        $c_start = ((int)$m[1] > 0) ? max(0, $size - (int)$m[1]) : $size;
      } else {
        $range = explode('-', $range);
        $c_start = (int)$range[0];
        $c_end = (isset($range[1]) && is_numeric($range[1])) ? (int)$range[1] : $end;
      };
      $c_end = ($c_end > $end) ? $end : $c_end;
      if ($c_start > $c_end || $c_start > $size - 1 || $c_end >= $size) {
        $this->addHeader($this->_sp . " 416 Requested Range Not Satisfiable");
        $this->addHeader("Content-Range", "bytes $start-$end/$size");
        $this->flushHeaders()->flushBody();
        return;
      };
      $start = $c_start;
      $end = $c_end;
      $length = $end - $start + 1;
      fseek($fp, $start);
      $this->addHeader($this->_sp . " 206 Partial Content");
      $this->addHeader("Content-Range", "bytes $start-$end/$size");
      $this->addHeader("Content-Length", (string)$length);
    } else {
      $this->addHeader("Content-Length", (string)$length);
    }

    $this->flushHeaders();
    $buffer = 1024 * 8;
    while (!feof($fp) && ($p = ftell($fp)) <= $end) {
      if ($p + $buffer > $end) {
        $buffer = $end - $p + 1;
      }
      if ($buffer <= 0) break;
      echo fread($fp, $buffer);
      flush();
    };
    fclose($fp);
  }

}

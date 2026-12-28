<?php

namespace Waxedphp\Waxedphp;

use Waxedphp\Waxedphp\Php\Config;
use Composer\Script\Event;
use Composer\Installer\PackageEvent;

class Install {

  const DEVINST = 'Waxedphp\Waxedphpdev\Install';

  static function configure() {
    $cfg = new Config();
    print_r($cfg->getConfig());
  }

  public static function postUpdate(Event $event)
  {
    $cls = self::DEVINST;
    if (class_exists($cls)) return $cls::postUpdate($event);
  }

  public static function postPackageInstall(PackageEvent $event)
  {
    $cls = self::DEVINST;
    if (class_exists($cls)) return $cls::postPackageInstall($event);
  }

  public static function postPackageUpdate(PackageEvent $event)
  {
    $cls = self::DEVINST;
    if (class_exists($cls)) return $cls::postPackageUpdate($event);
  }

  public static function postPackageUninstall(PackageEvent $event)
  {
    $cls = self::DEVINST;
    if (class_exists($cls)) return $cls::postPackageUninstall($event);
  }

}

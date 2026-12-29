# Waxedphp

Framework for rapid web frontend development, waxed as mustache.

Waxedphp lets PHP developers build interactive web pages with very little JavaScript or CSS of their own. You write Mustache templates and decide in PHP what should happen in the browser: show a template, update data, open a dialog, or go to another page.

```php
$waxed->pick('main')->display(['name' => 'Eva'], 'greeting');
$waxed->flush();
```

```html
<!-- greeting.html -->
<p>Hello, {{name}}!</p>
```

- **Mustache templates** with automatic HTML escaping
- **AJAX without JavaScript:** links and forms send actions, and PHP answers with commands for the browser
- **Plugins** for charts, tables, maps, editors, media players and more
- **Works with your framework,** or without one

## How it works

1. PHP renders the page with `view()`.
2. A click on a link, or a submitted form, sends an *action* to the server.
3. PHP answers with commands such as `display` or `redirect`.
4. The browser runs them. Templates are loaded when they are first needed.

## Requirements

- PHP 8.0 or newer
- Composer
- Node.js with npm, only for development and building assets

## Installation

```bash
composer require waxedphp/waxedphp
composer require --dev waxedphp/waxedphpdev
vendor/bin/wax --install
```

The second package contains the development tools and the `wax` command. It isn't needed on a production server. See [waxedphpdev](https://github.com/waxedphp/waxedphpdev) for all commands.

## Quick start

This is a complete application without any framework. Create the directories first:

```bash
mkdir -p public/html public/assets
```

### public/index.php

```php
<?php
require __DIR__ . '/../vendor/autoload.php';

use Waxedphp\Waxedphp\Waxed;

$path = (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// Only for PHP's built-in server: let it send existing files itself.
if (PHP_SAPI === 'cli-server' && is_file(__DIR__ . $path)) {
  return false;
}

session_start();
$_SESSION['csrf'] ??= bin2hex(random_bytes(32));

$development = getenv('APP_ENV') === 'development';

$waxed = new Waxed();
$waxed->setup([
  'development'   => $development,
  'design_path'   => __DIR__ . '/html/',
  'design_route'  => '/html/',
  'action_route'  => '/action',
  'plugin_route'  => '/plugin/',
  'assets_route'  => '/assets/',
  'writable_path' => __DIR__ . '/assets/',
  'nodejs_path'   => __DIR__ . '/../node_modules/',
  'vendor_path'   => __DIR__ . '/../vendor/',
]);
$waxed->setDefaults(['csrf' => $_SESSION['csrf']]);

// Development only: JavaScript and CSS of the plugins.
if ($development && str_starts_with($path, '/plugin/')) {
  $waxed->plugin->dispatch(ltrim($path, '/'));
  exit;
}

class Home {
  public function __construct(private Waxed $waxed) {}

  // Handles the action "greet".
  public function __greet(array $data): void {
    $name = is_string($data['name'] ?? null) ? trim($data['name']) : '';
    $this->waxed->pick('main')->display(['name' => $name ?: 'stranger'], 'greeting');
    $this->waxed->flush();
  }

  // Handles every unknown action.
  public function __default(array $data): void {
    $this->waxed->pick('main')->display([], 'form');
    $this->waxed->flush();
  }
}

if ($path === '/action' && $_SERVER['REQUEST_METHOD'] === 'POST') {
  $token = $_POST['csrf'] ?? null;
  if (!is_string($token) || !hash_equals($_SESSION['csrf'], $token)) {
    http_response_code(403);
    exit;
  }
  $waxed->action->register(new Home($waxed));
  $waxed->action->dispatch($_POST);
  exit;
}

// The page itself.
$waxed->plugin->uses('base')->inMethod('Home', 'index');
$waxed->pick('main')->display([], 'form');
echo $waxed->view('main', 'index', ['title' => 'My first page']);
```

### public/html/index.html

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>{{title}}</title>
</head>
<body>
  <h1>{{title}}</h1>
  <div id="main"></div>
</body>
</html>
```

### public/html/form.html

```html
<form method="post" action="{{ajax}}">
  <label>Your name: <input type="text" name="name"></label>
  <input type="hidden" name="action" value="greet">
  <input type="hidden" name="csrf" value="{{csrf}}">
  <button type="submit">Say hello</button>
</form>
```

### public/html/greeting.html

```html
<p>Hello, {{name}}!</p>
<a href="{{ajax}}" class="waxed-action" data-action="again" data-csrf="{{csrf}}">Try again</a>
```

### Run it

```bash
APP_ENV=development php -S localhost:8000 -t public public/index.php
```

Open http://localhost:8000 and send the form.

PHP's built-in server is only for development. On a real web server, send all requests that don't match an existing file to `public/index.php`.

More examples are in the [doc](doc) directory, including controllers for use inside a framework: [quick start with controllers](doc/quickstart.md).

## Actions

An action is a name sent by a link or a form:

```html
<a href="{{ajax}}" class="waxed-action" data-action="user/list">Users</a>
```

Register an object, and Waxedphp calls the method that belongs to the action. Only methods starting with `__` can be called, and slashes become underscores:

| Action | Method |
|---|---|
| `greet` | `__greet()` |
| `user/list` | `__user_list()` |
| anything unknown | `__default()` |

PHP's own magic methods, such as `__construct()`, are never called as actions. Every other public method starting with `__` can be called **by any visitor**, including inherited ones, so check permissions inside each method.

Every other `data-` attribute of the link, and every field of the form, arrives in the same array.

## Commands

Use `pick('id')` to choose the element, call one or more commands, then finish with `flush()`:

```php
$waxed->pick('userbox')->display(['user' => $user], 'user');
$waxed->title('Your profile')->scrollTop();
$waxed->flush();
```

| Command | What it does in the browser |
|---|---|
| `display($data, $template)` | Shows a template in the picked element |
| `append($data, $template)` | Adds a template to the end of the picked element |
| `inspire($data)` | Sends new data to a template that is already shown |
| `dialog($data, $template)` | Opens a dialog (needs a dialog plugin) |
| `dialogClose($signature)` | Closes a dialog |
| `invalidate($errors)` | Passes validation errors to the form plugins |
| `show()`, `hide()` | Shows or hides the picked element |
| `title($title)` | Changes the page title |
| `redirect($url)` | Goes to another page |
| `reload()` | Reloads the page |
| `scrollTo($name)`, `scrollTop()` | Scrolls the page |
| `load($action, $data)` | Makes the browser send another action |
| `hashState($hash)` | Changes the part of the URL after `#` |

`flush()` sends the answer and ends the script. Use `response()` instead if your framework sends the response itself; it returns the JSON as a string.

For a whole page, use `view($elementId, $template, $data)`. It returns the HTML.

## Templates

| Syntax | Meaning |
|---|---|
| `{{name}}` | Value, with HTML escaped |
| `{{{name}}}` | Value as raw HTML. Use it only for content you trust |
| `{{user.name}}` | Value inside another value |
| `{{#items}}…{{/items}}` | Repeat for each item, or show if the value is true |
| `{{^items}}…{{/items}}` | Show if the value is empty or false |
| `{{url\|safeurl}}` | Blocks dangerous links such as `javascript:` |

## Languages

Language files are named `<name>.<language>.php`. For example, `lang/messages.en.php`:

```php
<?php
return [
  'login' => [
    'title'  => 'Log in',
    'button' => 'Continue',
  ],
];
```

Choose the file, then the group with the `VOCAB` key. Its texts are available in the template as `{{title}}` and `{{button}}`:

```php
$waxed->vocab->setPath(__DIR__ . '/../lang');
$waxed->setVocab('messages', 'en');
$waxed->pick('main')->display(['VOCAB' => 'login'], 'login');
```

## Plugins

Each plugin is a separate Composer package. For example, to format JSON:

```bash
composer require waxedphp/jsonviewer
vendor/bin/wax --install=jsonviewer
```

Then add it on the pages that need it:

```php
$waxed->plugin->uses('base', 'jsonviewer');
```

Some of the available plugins:

| Purpose | Plugins |
|---|---|
| CSS frameworks | `bootstrap`, `pico`, `beercss` |
| Forms | `form`, `select2`, `datetime`, `toggles`, `dropzone` |
| Data | `tabulator`, `apexcharts`, `jsonviewer`, `leaflet` |
| Editors and code | `ace`, `suneditor`, `prism` |
| Media | `plyr`, `howler`, `slick`, `lightbox` |
| Dialogs and layout | `tingle`, `tabs`, `overlay` |

See [all packages on Packagist](https://packagist.org/packages/waxedphp/).

## Going to production

In development mode, plugins are served straight from their packages. For production, build them into one file for each page:

1. Tell `wax` where your directories are:

   ```bash
   vendor/bin/wax --development \
     --design-path="$PWD/public/html/" \
     --assets-path="$PWD/public/assets/" \
     --nodejs-path="$PWD/node_modules/"
   ```

2. Open every page once in development mode. `inMethod()` records which plugins it uses.

3. Build the files:

   ```bash
   vendor/bin/wax --compile
   ```

4. Copy the application to the server together with `public/assets`, and install it without the development tools:

   ```bash
   composer install --no-dev
   ```

Don't set `APP_ENV=development` on the server.

## Security

Waxedphp escapes template values and keeps template files inside their directory. These things are up to your application:

- **CSRF:** Waxedphp doesn't check tokens for you. The quick start shows one way to do it.
- **Permissions:** check in every action that the user is allowed to do it.
- **Links:** use `{{url|safeurl}}` for addresses entered by users.
- **Raw HTML:** never use `{{{…}}}` for text entered by users.
- **`behave()`:** it sends JavaScript code to the browser. Never put user input into it.
- **Development mode:** never turn it on on a public server.

Found a vulnerability? Please report it privately, not in a public issue.

## License

MIT

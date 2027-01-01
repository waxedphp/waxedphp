# Templater

This plugin loads again template.
It is usefull during "waxed->update".
Say, we have a displayed template, where we dont want to redraw everything.
We want only update elements, which data are in waxed->update bulk.
This is easily achieved, in plugins, with setRecord api method.
But there are small parts, where we want to redraw mustache template.

MIT license

### Add it to the page:

```php
$waxed->plugin->uses('base', 'tplt')->inMethod(__CLASS__, __FUNCTION__);
```

The module is called `tplt`, the class in HTML is `waxed-templater`. Until version 0.3.29, it was a part of `base`.


### HTML:

```

<div class="waxed-templater"
  data-name="payload"
  data-template="dialog"
></div>

```

### PHP:

```

$this->waxed->display([
  'payload' =>
    [
      'title' => 'Hello World!',
      'message' => 'Lorem ipsum dolor sic amet...',
    ],
], 'template');

```

### One text without a template:

```html
<div class="waxed-templater" data-name="note"></div>
```

A text is always shown as plain text, so it is safe for texts from users.

### HTML:

For HTML which you trust, use a template with three brackets.

In the page:

```html
<div class="waxed-templater" data-name="article" data-template="article"></div>
```

In `article.html`:

```html
<h2>{{title}}</h2>
{{{content}}}
```

In PHP:

```php
$waxed->pick('main')->display([
  'article' => [
    'title' => 'Hello World!',
    'content' => '<p>This is <b>my own</b> HTML.</p>',
  ],
], 'template');
```

**Never use `{{{…}}}` for texts from users**, unless you cleaned them.

The attribute `data-html="allowed"` from older versions has no effect.

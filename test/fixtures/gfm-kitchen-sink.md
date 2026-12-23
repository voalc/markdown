# GFM Kitchen Sink – Parser Compatibility Test

## 1. Headings

# Heading 1
## Heading 2
### Heading 3
#### Heading 4
##### Heading 5
###### Heading 6

## 2. Text Formatting

**Bold text**

__Bold using underscores__

*Italic text*

_Italic using underscores_

***Bold and italic***

~~Strikethrough text~~

`Inline code`

Normal text with **bold**, *italic*, ~~deleted~~ and `code` mixed together.

> Blockquote with normal text.
>
> **Bold text inside blockquote**
>
> Nested blockquote:
> > This is a nested blockquote.

## 3. Lists

### Unordered Lists

- First item
- Second item
  - Nested item
  - Another nested item
    - Third-level item
- Final item

* Alternative bullet
+ Another bullet

### Ordered Lists

1. First item
2. Second item
3. Third item
   1. Nested ordered item
   2. Another nested item
4. Fourth item

### Task Lists (GFM)

- [x] Completed task
- [ ] Pending task
- [x] Markdown parser implemented
- [ ] HTML renderer implemented
  - [x] Heading support
  - [ ] Table support

## 4. Tables

| ID | Name | Department | Status |
|:---|:---:|---:|---|
| 01 | Amal | Engineering | Active |
| 02 | Alex | Design | Active |
| 03 | John | Development | Pending |

### Table with Formatting

| Feature | Description | Supported |
|---|---|---|
| **Bold** | `Strong emphasis` | Yes |
| *Italic* | Emphasis | Yes |
| ~~Strike~~ | Deleted text | Yes |
| [Link](https://example.com) | Hyperlink | Yes |
| ![Image](https://placehold.co/30x30) | Image | Yes |

## 5. Links

[OpenAI](https://openai.com)

[GitHub](https://github.com "GitHub Homepage")

<https://example.com>

<developer@example.com>

[Relative link](./documentation/index.md)

[Section link](#10-html-elements)

[Reference link][docs]

[docs]: https://example.com/docs "Documentation"

<!-- 1. Standard External Link (New Tab) -->
<a href="https://example.com" target="_blank" rel="noopener noreferrer">External Link</a>

<!-- 2. User-Generated / Untrusted External Link -->
<a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow ugc">User Link</a>

<!-- 3. Sponsored / Affiliate Link -->
<a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow sponsored">Sponsored Link</a>

<!-- 4. Same-Tab External Link with Referrer Privacy -->
<a href="https://example.com" rel="noreferrer" referrerpolicy="no-referrer">Private Link</a>

<!-- 5. Internal Relative Path -->
<a href="/guide">Guide</a>

<!-- 6. Same-Page Anchor Jump -->
<a href="#section-1">Jump to Section</a>

<!-- 7. Accessible Link with Screen-Reader Label & Tooltip -->
<a href="https://example.com" target="_blank" rel="noopener noreferrer" aria-label="Read full report on Example" title="Opens in new tab">Read More</a>

<!-- 8. Localized External Link -->
<a href="https://example.com" target="_blank" rel="noopener noreferrer" hreflang="es">Versión en Español</a>

<!-- 9. Email Trigger -->
<a href="mailto:user@example.com">Send Email</a>

<!-- 10. Phone Trigger -->
<a href="tel:+1234567890">Call Now</a>


## 6. Images

![Sample image](https://placehold.co/600x300 "Sample Image")

![Alternative text](https://placehold.co/200x100)

[![Clickable image](https://placehold.co/150x80)](https://example.com)

## 7. Code Blocks

Inline code: `console.log("Hello World")`

```javascript
const greeting = "Hello World";

function greet(name) {
    return `${greeting}, ${name}!`;
}

console.log(greet("Amal"));
```

```python
def calculate_area(radius):
    return 3.14159 * radius ** 2

print(calculate_area(5))
```

```c
#include <stdio.h>

int main(void) {
    printf("Hello World\n");
    return 0;
}
```

```html
<div class="container" id="main">
    <h1>Hello World</h1>
    <p>Testing HTML rendering.</p>
</div>
```

```json
{
    "project": "Markdown Converter",
    "version": "1.0.0",
    "supported": true,
    "features": [
        "GFM",
        "HTML",
        "Tables"
    ]
}
```

```
Plain text code block
No syntax highlighting expected
```

## 8. Horizontal Rules

---

***

___

- - -

* * *

## 9. Escaping Characters

\*Not italic\*

\**Not bold\**

\# Not a heading

\[Not a link\]

\`Not inline code\`

\\ Backslash

&amp; &lt; &gt; &quot; &#39;

## 10. HTML Elements

### Basic HTML

<div>
    <p>This is a paragraph inside a div.</p>
    <span>Inline span element</span>
    <br>
    <hr>
</div>

### Attributes

<div
    id="main-container"
    class="container primary"
    title="Main Container"
    lang="en"
    dir="ltr"
    data-category="testing"
    data-version="1.0"
    aria-label="Main content">

    <p class="description" id="intro">
        Testing HTML attributes.
    </p>

</div>

### Text Formatting Tags

<strong>Strong text</strong>

<b>Bold text</b>

<em>Emphasized text</em>

<i>Italic text</i>

<mark>Highlighted text</mark>

<small>Small text</small>

<del>Deleted text</del>

<ins>Inserted text</ins>

<sub>Subscript</sub>

<sup>Superscript</sup>

<abbr title="HyperText Markup Language">HTML</abbr>

<kbd>Ctrl + S</kbd>

<samp>Sample output</samp>

<var>x</var>

<time datetime="2026-12-20">December 20, 2026</time>

### Semantic HTML

<header>
    <h2>Website Header</h2>
</header>

<nav aria-label="Main navigation">
    <a href="/">Home</a>
    <a href="/about">About</a>
</nav>

<main>
    <article>
        <h2>Article Title</h2>
        <p>Article content goes here.</p>
    </article>

    <section>
        <h3>Related Content</h3>
        <p>Section content.</p>
    </section>

    <aside>
        Additional information.
    </aside>
</main>

<footer>
    Copyright 2026
</footer>

### HTML Tables

<table border="1" cellpadding="8" cellspacing="0">
    <caption>Student Information</caption>

    <thead>
        <tr>
            <th scope="col">Name</th>
            <th scope="col">Course</th>
            <th scope="col">Grade</th>
        </tr>
    </thead>

    <tbody>
        <tr>
            <td>Amal</td>
            <td>Mechanical Engineering</td>
            <td>A</td>
        </tr>
        <tr>
            <td>Alex</td>
            <td>Computer Science</td>
            <td>B+</td>
        </tr>
    </tbody>

    <tfoot>
        <tr>
            <td colspan="2">Total Students</td>
            <td>2</td>
        </tr>
    </tfoot>
</table>

### HTML Forms

<form action="/submit" method="post">

    <label for="username">Username:</label>

    <input
        type="text"
        id="username"
        name="username"
        placeholder="Enter username"
        required
        minlength="3"
        maxlength="20">

    <label for="email">Email:</label>

    <input
        type="email"
        id="email"
        name="email"
        autocomplete="email">

    <label for="message">Message:</label>

    <textarea
        id="message"
        name="message"
        rows="4"
        cols="40"
        placeholder="Write something..."></textarea>

    <button type="submit">Submit</button>

    <button type="reset">Reset</button>

</form>

### Interactive HTML

<details>
    <summary>Click to expand</summary>
    <p>Hidden content revealed after clicking.</p>
</details>

<details open>
    <summary>Initially expanded</summary>
    <p>This content is visible by default.</p>
</details>

<progress value="70" max="100">70%</progress>

<meter value="0.6" min="0" max="1">60%</meter>

<dialog open>
    <p>Sample dialog content.</p>
</dialog>

### HTML Media

<img
    src="https://placehold.co/400x200"
    alt="Sample image"
    width="400"
    height="200"
    loading="lazy"
    title="Example image">

<video
    controls
    width="640"
    height="360"
    poster="https://placehold.co/640x360">

    <source src="sample.mp4" type="video/mp4">
    Your browser does not support video.
</video>

<audio controls preload="metadata">
    <source src="sample.mp3" type="audio/mpeg">
</audio>

## 11. HTML and CSS Attributes

<div
    style="
        background-color: #f5f5f5;
        padding: 20px;
        border: 1px solid #ddd;
        border-radius: 8px;
    ">

    <h3 style="color: #2563eb;">
        Styled HTML Heading
    </h3>

    <p style="font-size: 16px; line-height: 1.6;">
        Testing inline CSS attributes.
    </p>

    <a
        href="https://example.com"
        target="_blank"
        rel="noopener noreferrer"
        style="color: green; text-decoration: none;">

        Visit Website

    </a>

</div>

## 12. Mathematical and Special Characters

Copyright: &copy;

Registered: &reg;

Trademark: &trade;

Less than: &lt;

Greater than: &gt;

Ampersand: &amp;

Euro: &euro;

Degree: &deg;

Plus-minus: &plusmn;

Multiplication: &times;

Division: &divide;

Greek: &alpha; &beta; &gamma; &pi;

Superscript: x<sup>2</sup>

Subscript: H<sub>2</sub>O

## 13. Mixed Markdown and HTML

This paragraph contains <strong>HTML bold</strong> text.

Here is a <span class="highlight" data-type="test">custom span</span>.

A line break follows.<br>
This is the next line.

**Bold with *nested italic* formatting**

*Italic with **nested bold** formatting*

~~Deleted text with `inline code`~~

> **Important:**
>
> - First item
> - Second item
>   - Nested item

## 14. HTML Comments

<!-- This is an HTML comment -->

<!--
    Multiline HTML comment.
    This should not appear in rendered output.
-->

## 15. Edge Cases

#

**

---

[]()

![](https://placehold.co/100x100)

` `

>

<div></div>

<span></span>

Normal paragraph after empty elements.

## 16. Security and Sanitization Tests

<script>alert("XSS test")</script>

<img src="x" onerror="alert('XSS')">

<a href="javascript:alert('XSS')">Unsafe link</a>

<div onclick="alert('XSS')">
    Event handler test.
</div>

<iframe src="https://example.com"></iframe>

<style>
    body {
        display: none;
    }
</style>

## 17. Final Mixed Content

# Final Test Section

This section combines **bold**, *italic*, ~~strikethrough~~, `inline code`, and [links](https://example.com).

- [x] Markdown parsing
- [ ] HTML parsing
- [ ] Attribute extraction
- [ ] AST generation
- [ ] HTML rendering
- [ ] Sanitization

| Component | Status |
|---|---|
| Parser | Testing |
| AST | Pending |
| Renderer | Pending |

> Final verification:
>
> > All supported syntax should produce the expected AST structure.

<div id="final-test" class="test-container" data-status="complete">
    <p><strong>End of Kitchen Sink Test.</strong></p>
</div>

# Newly suggested HTML Test Cases

<!-- ==========================================
     1. TEXT FORMATTING & SEMANTICS
========================================== -->
<p>
  Standard inline tags: <b>bold</b>, <strong>strong</strong>, <i>italic</i>, <em>emphasis</em>, 
  <u>underline</u>, <s>strikethrough</s>, <del>deleted</del>, <ins>inserted</ins>, 
  <small>small text</small>, <mark>highlighted text</mark>, and <code>inline code</code>.
</p>

<p>
  Scientific & Technical: H<sub>2</sub>O, E=mc<sup>2</sup>, 
  <var>x</var> = <samp>42</samp>, press <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd>, 
  and <abbr title="Static Site Generator">SSG</abbr>.
</p>

<p>
  Inline quote: <q cite="https://example.com">Simplicity is prerequisite for reliability.</q>
</p>

<!-- ==========================================
     2. HEADINGS & ALIGNMENT (NO CSS NEEDED)
========================================== -->
<h1 align="center">Centered H1 Heading</h1>
<h2 align="right">Right-Aligned H2 Heading</h2>
<h3 align="left">Left-Aligned H3 Heading</h3>

<div align="center">
  <p>Centered block container with a horizontal rule below.</p>
  <hr>
</div>

<p align="justify">
  Justified paragraph text to test alignment attributes without using inline CSS styles.
</p>

<!-- ==========================================
     3. SAFE ANCHOR TAG COMBINATIONS (NO DOWNLOAD)
========================================== -->
<ul>
  <li><a href="https://example.com" target="_blank" rel="noopener noreferrer">External Link (New Tab)</a></li>
  <li><a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow ugc">User-Generated Link</a></li>
  <li><a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow sponsored">Sponsored Link</a></li>
  <li><a href="https://example.com" rel="noreferrer" referrerpolicy="no-referrer">Private Same-Tab Link</a></li>
  <li><a href="https://example.com" target="_blank" rel="noopener noreferrer" hreflang="en" aria-label="Accessible description" title="Hover tooltip">Accessible Localized Link</a></li>
  <li><a href="/docs/getting-started">Internal Relative Link</a></li>
  <li><a href="#section-tables">Same-Page Anchor Jump</a></li>
  <li><a href="mailto:hello@example.com">Email Link</a></li>
  <li><a href="tel:+1234567890">Phone Link</a></li>
</ul>

<!-- ==========================================
     4. INTERACTIVE DISCLOSURE & QUOTES
========================================== -->
<details open>
  <summary>Expanded Accordion (has <code>open</code> attribute)</summary>
  <p>Visible by default. Users can click the summary to collapse it.</p>
</details>

<details>
  <summary>Collapsed Accordion (default state)</summary>
  <p>Hidden by default until clicked.</p>
</details>

<blockquote cite="https://example.com">
  <p>Blockquote with a valid <code>cite</code> attribute.</p>
</blockquote>

<pre><code>// Preformatted code block
function hello() {
  return "Safe GFM";
}</code></pre>

<!-- ==========================================
     5. LISTS (ORDERED, UNORDERED, DEFINITION)
========================================== -->
<ol start="5" type="A">
  <li>Ordered list starting at E</li>
  <li value="10">Explicitly jumped to J</li>
</ol>

<dl>
  <dt>SSG</dt>
  <dd>Static Site Generator</dd>
  <dt>GFM</dt>
  <dd>GitHub Flavored Markdown</dd>
</dl>

<!-- ==========================================
     6. IMAGES & THEME-AWARE MEDIA
========================================== -->
<div align="center">
  <img src="https://example.com" alt="Site Banner" width="600" height="200" align="center" loading="lazy">
</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://example.com">
  <source media="(prefers-color-scheme: light)" srcset="https://example.com">
  <img src="https://example.com" alt="Theme-adaptive Logo" width="150" height="50">
</picture>

<!-- ==========================================
     7. TABLES WITH CELL SPANNING & ALIGNMENT
========================================== -->
<table id="section-tables" align="center">
  <thead>
    <tr>
      <th align="left">Feature</th>
      <th align="center">Supported</th>
      <th align="right">Notes</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="left">Colspan Test</td>
      <td colspan="2" align="center">Spans across two columns</td>
    </tr>
    <tr>
      <td rowspan="2" align="left">Rowspan Test</td>
      <td align="center">Row 1</td>
      <td align="right">Data A</td>
    </tr>
    <tr>
      <td align="center">Row 2</td>
      <td align="right">Data B</td>
    </tr>
  </tbody>
</table>


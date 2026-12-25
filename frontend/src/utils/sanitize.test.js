/**
 * Unit Tests for HTML Sanitization Utility
 * Tests XSS protection, sanitization modes, and accessibility preservation
 */

import { describe, test, expect } from 'vitest'
import {
  sanitizeHTML,
  sanitizeStrict,
  sanitizeRich,
  cleanPage,
  stripHTML,
  isSafeURL,
  sanitizeURL
} from './sanitize'

describe('XSS Protection - Script Injection', () => {
  test('blocks <script> tags', () => {
    const dirty = '<p>Hello</p><script>alert("xss")</script>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('script')
    expect(clean).not.toContain('alert')
    expect(clean).toContain('<p>Hello</p>')
  })

  test('blocks <script> tags with attributes', () => {
    const dirty = '<script type="text/javascript">alert(1)</script>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('script')
    expect(clean).toBe('')
  })

  test('blocks inline script in various forms', () => {
    const attacks = [
      '<script>alert(1)</script>',
      '<SCRIPT>alert(1)</SCRIPT>',
      '<script src="http://evil.com/xss.js"></script>',
      '<script>eval("alert(1)")</script>'
    ]

    attacks.forEach(attack => {
      const clean = sanitizeHTML(attack)
      expect(clean).not.toContain('script')
      expect(clean).not.toContain('alert')
    })
  })
})

describe('XSS Protection - Event Handler Injection', () => {
  test('blocks onerror in img tags', () => {
    const dirty = '<img src=x onerror=alert(1)>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('onerror')
    expect(clean).not.toContain('alert')
  })

  test('blocks onclick in links', () => {
    const dirty = '<a href="#" onclick="alert(1)">click</a>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('onclick')
    expect(clean).not.toContain('alert')
  })

  test('blocks all event handlers', () => {
    const eventHandlers = [
      '<div onload="alert(1)">test</div>',
      '<body onload="alert(1)">test</body>',
      '<img onmouseover="alert(1)">',
      '<a onmouseenter="alert(1)">link</a>',
      '<input onfocus="alert(1)">',
      '<form onsubmit="alert(1)">',
      '<button ondblclick="alert(1)">Click</button>'
    ]

    eventHandlers.forEach(handler => {
      const clean = sanitizeHTML(handler)
      expect(clean).not.toContain('alert')
      expect(clean).not.toMatch(/on\w+=/i)
    })
  })
})

describe('XSS Protection - JavaScript Protocol Injection', () => {
  test('blocks javascript: URLs in links', () => {
    const dirty = '<a href="javascript:alert(1)">click</a>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('javascript:')
    expect(clean).not.toContain('alert')
  })

  test('blocks javascript: URLs with encoding', () => {
    const attacks = [
      '<a href="javascript:alert(1)">click</a>',
      '<a href="JaVaScRiPt:alert(1)">click</a>',
      '<a href="&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;&#58;alert(1)">click</a>'
    ]

    attacks.forEach(attack => {
      const clean = sanitizeHTML(attack)
      expect(clean).not.toContain('javascript')
      expect(clean).not.toContain('alert')
    })
  })

  test('strips an img src whose data: URL carries a script tag', () => {
    const dirty = '<img src="data:text/html,<script>alert(1)</script>">'
    const clean = sanitizeHTML(dirty)
    // The tag survives; the src does not.
    expect(clean).toContain('<img')
    expect(clean).not.toContain('data:text/html')
    expect(clean).not.toContain('script')
  })

  test('blocks vbscript: URLs', () => {
    const dirty = '<a href="vbscript:msgbox(1)">click</a>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('vbscript')
  })
})

describe('XSS Protection - CSS Injection', () => {
  test('blocks expression() in style attribute', () => {
    const dirty = '<div style="width:expression(alert(1))">test</div>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('expression')
    expect(clean).not.toContain('alert')
  })

  test('blocks -moz-binding in style', () => {
    const dirty = '<div style="-moz-binding:url(http://evil.com/xss.xml)">test</div>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('moz-binding')
  })

  test('blocks behavior in style (IE)', () => {
    const dirty = '<div style="behavior:url(xss.htc)">test</div>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('behavior')
  })
})

describe('XSS Protection - HTML Injection', () => {
  test('blocks iframe tags', () => {
    const dirty = '<iframe src="http://evil.com"></iframe>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('iframe')
  })

  test('blocks embed tags', () => {
    const dirty = '<embed src="http://evil.com/xss.swf">'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('embed')
  })

  test('blocks object tags', () => {
    const dirty = '<object data="http://evil.com/xss.swf"></object>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('object')
  })

  test('blocks meta refresh', () => {
    const dirty = '<meta http-equiv="refresh" content="0;url=http://evil.com">'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('meta')
  })
})

describe('Sanitization Modes - Strict', () => {
  test('strict mode removes images', () => {
    const dirty = '<p>Text</p><img src="pic.jpg" alt="test">'
    const clean = sanitizeStrict(dirty)
    expect(clean).toContain('<p>Text</p>')
    expect(clean).not.toContain('img')
    expect(clean).not.toContain('src')
  })

  test('strict mode removes links', () => {
    const dirty = '<p>Text</p><a href="https://example.com">link</a>'
    const clean = sanitizeStrict(dirty)
    expect(clean).toContain('Text')
    expect(clean).not.toContain('href')
    expect(clean).not.toContain('<a')
  })

  test('strict mode preserves basic formatting', () => {
    const dirty = '<p>Normal text</p><strong>Bold</strong><em>Italic</em><code>code</code>'
    const clean = sanitizeStrict(dirty)
    expect(clean).toContain('<p>Normal text</p>')
    expect(clean).toContain('<strong>Bold</strong>')
    expect(clean).toContain('<em>Italic</em>')
    expect(clean).toContain('<code>code</code>')
  })

  test('strict mode removes tables', () => {
    const dirty = '<table><tr><td>cell</td></tr></table>'
    const clean = sanitizeStrict(dirty)
    expect(clean).not.toContain('table')
    expect(clean).not.toContain('tr')
    expect(clean).not.toContain('td')
  })

  test('strict mode via sanitizeHTML function', () => {
    const dirty = '<p>Text</p><img src="pic.jpg">'
    const clean = sanitizeHTML(dirty, { mode: 'strict' })
    expect(clean).not.toContain('img')
  })
})

describe('Sanitization Modes - Default', () => {
  test('default mode preserves links', () => {
    const dirty = '<p>Check out <a href="https://example.com">this link</a></p>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('<a')
    expect(clean).toContain('href="https://example.com"')
  })

  test('default mode preserves images', () => {
    const dirty = '<img src="https://example.com/pic.jpg" alt="test">'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('<img')
    expect(clean).toContain('src')
    expect(clean).toContain('alt')
  })

  test('default mode preserves tables', () => {
    const dirty = '<table><thead><tr><th>Header</th></tr></thead><tbody><tr><td>Data</td></tr></tbody></table>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('<table')
    expect(clean).toContain('<thead')
    expect(clean).toContain('<th>Header</th>')
    expect(clean).toContain('<td>Data</td>')
  })

  test('default mode preserves formatting', () => {
    const dirty = '<h1>Title</h1><p>Text with <strong>bold</strong> and <em>italic</em></p><blockquote>Quote</blockquote>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('<h1>Title</h1>')
    expect(clean).toContain('<strong>bold</strong>')
    expect(clean).toContain('<em>italic</em>')
    expect(clean).toContain('<blockquote>Quote</blockquote>')
  })
})

describe('Sanitization Modes - Rich', () => {
  test('rich mode preserves images', () => {
    const dirty = '<p>Text</p><img src="https://example.com/pic.jpg" alt="test">'
    const clean = sanitizeRich(dirty)
    expect(clean).toContain('<img')
    expect(clean).toContain('src')
    expect(clean).toContain('alt')
  })

  test('rich mode preserves links (target may be stripped for security)', () => {
    const dirty = '<a href="https://example.com" target="_blank">link</a>'
    const clean = sanitizeRich(dirty)
    expect(clean).toContain('href')
    // Note: DOMPurify may strip 'target' for security reasons
    // This is acceptable as it prevents tab-napping attacks
  })

  test('rich mode preserves complex formatting', () => {
    const dirty = `
      <h2>Section Title</h2>
      <p>Paragraph with <strong>bold</strong> and <em>italic</em></p>
      <ul>
        <li>Item 1</li>
        <li>Item 2</li>
      </ul>
      <img src="pic.jpg" alt="Picture">
      <blockquote>A quote</blockquote>
    `
    const clean = sanitizeRich(dirty)
    expect(clean).toContain('<h2>Section Title</h2>')
    expect(clean).toContain('<ul>')
    expect(clean).toContain('<li>Item 1</li>')
    expect(clean).toContain('<img')
    expect(clean).toContain('<blockquote>A quote</blockquote>')
  })

  test('rich mode via sanitizeHTML function', () => {
    const dirty = '<p>Text</p><img src="pic.jpg">'
    const clean = sanitizeHTML(dirty, { mode: 'rich' })
    expect(clean).toContain('img')
  })
})

describe('ARIA Attribute Preservation', () => {
  test('preserves aria-label', () => {
    const dirty = '<span aria-label="Close dialog">X</span>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('aria-label')
    expect(clean).toContain('Close dialog')
  })

  test('preserves aria-labelledby', () => {
    const dirty = '<div aria-labelledby="title-id">Content</div>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('aria-labelledby')
  })

  test('preserves aria-describedby', () => {
    const dirty = '<span aria-describedby="help-text">Text</span>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('aria-describedby')
  })

  test('preserves aria-hidden', () => {
    const dirty = '<span aria-hidden="true">Icon</span>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('aria-hidden')
  })

  test('preserves aria-expanded', () => {
    const dirty = '<div aria-expanded="false">Toggle</div>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('aria-expanded')
  })

  test('preserves role attribute', () => {
    const dirty = '<div role="alert">Warning message</div>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('role')
    expect(clean).toContain('alert')
  })

  test('strips tabindex and keeps the content', () => {
    expect(sanitizeHTML('<div tabindex="0">Focusable</div>')).toBe('<div>Focusable</div>')
  })

  test('preserves multiple ARIA attributes', () => {
    const dirty = '<div aria-label="Menu" aria-expanded="false" aria-controls="menu-panel" role="group">Menu</div>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('aria-label')
    expect(clean).toContain('aria-expanded')
    expect(clean).toContain('aria-controls')
    expect(clean).toContain('role')
  })

  test('strict mode preserves essential ARIA attributes', () => {
    const dirty = '<div aria-label="Description" role="alert">Message</div>'
    const clean = sanitizeStrict(dirty)
    expect(clean).toContain('aria-label')
    expect(clean).toContain('role')
  })
})

describe('URL Sanitization - isSafeURL', () => {
  test('blocks javascript: protocol', () => {
    expect(isSafeURL('javascript:alert(1)')).toBe(false)
  })

  test('blocks javascript: with mixed case', () => {
    expect(isSafeURL('JaVaScRiPt:alert(1)')).toBe(false)
  })

  test('blocks data: protocol', () => {
    expect(isSafeURL('data:text/html,<script>alert(1)</script>')).toBe(false)
  })

  test('blocks vbscript: protocol', () => {
    expect(isSafeURL('vbscript:msgbox(1)')).toBe(false)
  })

  test('blocks file: protocol', () => {
    expect(isSafeURL('file:///etc/passwd')).toBe(false)
  })

  test('blocks about: protocol', () => {
    expect(isSafeURL('about:blank')).toBe(false)
  })

  test('allows https: URLs', () => {
    expect(isSafeURL('https://example.com')).toBe(true)
  })

  test('allows http: URLs', () => {
    expect(isSafeURL('http://example.com')).toBe(true)
  })

  test('allows mailto: URLs', () => {
    expect(isSafeURL('mailto:user@example.com')).toBe(true)
  })

  test('refuses every scheme that is not on the list', () => {
    for (const url of ['tel:+1234567890', 'ftp://example.com/x', 'blob:https://example.com/1', 'foo:bar']) {
      expect(isSafeURL(url), url).toBe(false)
    }
  })

  test('refuses schemes hidden with control characters', () => {
    for (const url of ['java\tscript:alert(1)', 'java\nscript:alert(1)', '\u0001javascript:alert(1)', 'da\rta:text/html,x']) {
      expect(isSafeURL(url), JSON.stringify(url)).toBe(false)
    }
  })

  test('refuses blank and unparseable URLs', () => {
    expect(isSafeURL('   ')).toBe(false)
    expect(isSafeURL('https://')).toBe(false)
  })

  test('allows relative URLs', () => {
    for (const url of ['/courses/', '#part', '?q=a:b', 'page.html', '../up']) {
      expect(isSafeURL(url), url).toBe(true)
    }
  })

  test('returns false for null/undefined', () => {
    expect(isSafeURL(null)).toBe(false)
    expect(isSafeURL(undefined)).toBe(false)
    expect(isSafeURL('')).toBe(false)
  })

  test('handles URLs with whitespace', () => {
    expect(isSafeURL('  javascript:alert(1)  ')).toBe(false)
    expect(isSafeURL('  https://example.com  ')).toBe(true)
  })
})

describe('URL Sanitization - sanitizeURL', () => {
  test('returns empty string for javascript: URLs', () => {
    expect(sanitizeURL('javascript:alert(1)')).toBe('')
  })

  test('returns empty string for data: URLs', () => {
    expect(sanitizeURL('data:text/html,<script>alert(1)</script>')).toBe('')
  })

  test('preserves safe HTTPS URLs', () => {
    const url = 'https://example.com/path?query=1'
    expect(sanitizeURL(url)).toBe(url)
  })

  test('preserves safe HTTP URLs', () => {
    const url = 'http://example.com'
    expect(sanitizeURL(url)).toBe(url)
  })

  test('trims whitespace from URLs', () => {
    expect(sanitizeURL('  https://example.com  ')).toBe('https://example.com')
  })

  test('returns empty string for invalid input', () => {
    expect(sanitizeURL(null)).toBe('')
    expect(sanitizeURL(undefined)).toBe('')
    expect(sanitizeURL('')).toBe('')
  })
})

describe('stripHTML Function', () => {
  test('removes all HTML tags', () => {
    const html = '<p>Hello <strong>World</strong></p>'
    const plain = stripHTML(html)
    expect(plain).toBe('Hello World')
    expect(plain).not.toContain('<')
    expect(plain).not.toContain('>')
  })

  test('removes scripts and content', () => {
    const html = 'Text<script>alert(1)</script>More text'
    const plain = stripHTML(html)
    expect(plain).not.toContain('script')
    expect(plain).not.toContain('alert')
  })

  test('handles empty input', () => {
    expect(stripHTML('')).toBe('')
    expect(stripHTML(null)).toBe('')
    expect(stripHTML(undefined)).toBe('')
  })

  test('handles plain text', () => {
    const text = 'Just plain text'
    expect(stripHTML(text)).toBe(text)
  })
})

describe('Custom Configuration', () => {
  test('allows custom ALLOWED_TAGS', () => {
    const dirty = '<p>Keep</p><div>Remove</div>'
    const clean = sanitizeHTML(dirty, {
      config: { ALLOWED_TAGS: ['p'] }
    })
    expect(clean).toContain('<p>Keep</p>')
    expect(clean).not.toContain('div')
  })

  test('custom config overrides mode', () => {
    const dirty = '<img src="pic.jpg"><p>Text</p>'
    const clean = sanitizeHTML(dirty, {
      mode: 'rich',
      config: { ALLOWED_TAGS: ['p'] }
    })
    expect(clean).toContain('<p>Text</p>')
    expect(clean).not.toContain('img')
  })
})

describe('Edge Cases and Input Validation', () => {
  test('handles empty string', () => {
    expect(sanitizeHTML('')).toBe('')
  })

  test('handles null input', () => {
    expect(sanitizeHTML(null)).toBe('')
  })

  test('handles undefined input', () => {
    expect(sanitizeHTML(undefined)).toBe('')
  })

  test('handles non-string input', () => {
    expect(sanitizeHTML(123)).toBe('')
    expect(sanitizeHTML({})).toBe('')
    expect(sanitizeHTML([])).toBe('')
  })

  test('handles very long input', () => {
    const longString = '<p>' + 'a'.repeat(10000) + '</p>'
    const clean = sanitizeHTML(longString)
    expect(clean).toContain('<p>')
    expect(clean.length).toBeGreaterThan(1000)
  })

  test('handles malformed HTML', () => {
    const malformed = '<p>Unclosed <div>Nested <span>Tags'
    const clean = sanitizeHTML(malformed)
    expect(clean).not.toContain('undefined')
  })

  test('handles HTML entities', () => {
    const html = '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>'
    const clean = sanitizeHTML(html)
    expect(clean).toContain('&lt;')
    expect(clean).toContain('&gt;')
  })
})

describe('Real-World Attack Vectors', () => {
  test('blocks SVG with embedded script', () => {
    const dirty = '<svg onload=alert(1)></svg>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('onload')
    expect(clean).not.toContain('alert')
  })

  test('sanitizes base64 encoded XSS (removes malicious content)', () => {
    const dirty = '<img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+">'
    const clean = sanitizeHTML(dirty)
    expect(clean).toBe('<img>')
  })

  test('blocks HTML5 form attributes', () => {
    const dirty = '<form><input name="test" formaction="javascript:alert(1)"></form>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('formaction')
    expect(clean).not.toContain('javascript')
  })

  test('blocks CSS import XSS', () => {
    const dirty = '<style>@import "javascript:alert(1)";</style>'
    const clean = sanitizeHTML(dirty)
    expect(clean).not.toContain('style')
    expect(clean).not.toContain('import')
  })
})

describe('Link Sanitization', () => {
  test('preserves safe https links', () => {
    const dirty = '<a href="https://example.com">Link</a>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('href="https://example.com"')
  })

  test('preserves mailto links', () => {
    const dirty = '<a href="mailto:user@example.com">Email</a>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('href="mailto:user@example.com"')
  })

  test('preserves tel links', () => {
    const dirty = '<a href="tel:+1234567890">Call</a>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('href="tel:+1234567890"')
  })

  test('preserves links in rich mode (target may be stripped)', () => {
    const dirty = '<a href="https://example.com" target="_blank">Link</a>'
    const clean = sanitizeRich(dirty)
    expect(clean).toContain('href="https://example.com"')
    // Note: target attribute may be stripped to prevent tab-napping attacks
  })

  test('preserves safe links (rel may be stripped)', () => {
    const dirty = '<a href="https://example.com" rel="noopener noreferrer">Link</a>'
    const clean = sanitizeHTML(dirty)
    expect(clean).toContain('href="https://example.com"')
    // Note: rel attribute may be stripped by DOMPurify's security policy
  })
})

describe('Form controls and data: images', () => {
  test.each([['default', sanitizeHTML], ['rich', sanitizeRich]])('%s mode drops form controls', (_mode, sanitize) => {
    const dirty =
      '<p>Before</p><form action="https://evil.example"><input type="password" value="x">' +
      '<select><option>One</option></select><textarea>Two</textarea>' +
      '<button type="submit" disabled>Log in</button></form>'
    const clean = sanitize(dirty)
    expect(clean).toContain('<p>Before</p>')
    expect(clean).not.toMatch(/<(form|input|select|option|textarea|button)/i)
  })

  test.each([['default', sanitizeHTML], ['rich', sanitizeRich]])('%s mode drops their attributes', (_mode, sanitize) => {
    expect(sanitize('<div type="text" value="x" disabled tabindex="0">Hi</div>')).toBe('<div>Hi</div>')
  })

  test.each([['default', sanitizeHTML], ['rich', sanitizeRich]])('%s mode drops data: images', (_mode, sanitize) => {
    for (const src of ['data:image/png;base64,iVBORw0KGgo=', ' DATA:image/svg+xml,x', 'data:text/html,hello']) {
      expect(sanitize(`<img src="${src}" alt="A">`), src).toBe('<img alt="A">')
    }
  })

  test('keeps images served from a URL', () => {
    const html = '<img src="/media/images/a.png" alt="A">'
    expect(sanitizeRich(html)).toBe(html)
  })

  test('keeps form tags shown as code', () => {
    const html = '<p><code>&lt;input type="text"&gt;</code></p>'
    expect(sanitizeRich(html)).toBe(html)
  })
})

describe('Bold and italic written by the Wagtail editor', () => {
  test('keeps <b> and <i> in the default and rich modes', () => {
    const html = '<p>A <b>tag</b> and an <i>aside</i></p>'
    expect(sanitizeHTML(html)).toBe(html)
    expect(sanitizeRich(html)).toBe(html)
  })

  test('still strips event handlers and styles from them', () => {
    const dirty = '<b onclick="alert(1)" style="position:fixed">x</b><i onmouseover="alert(1)">y</i>'
    expect(sanitizeRich(dirty)).toBe('<b>x</b><i>y</i>')
  })

  test('strict mode still drops them and keeps the words', () => {
    expect(sanitizeStrict('<b>x</b><i>y</i>')).toBe('xy')
  })
})

describe('cleanPage', () => {
  const clean = (html) => {
    const { body } = new DOMParser().parseFromString(`<!doctype html>${html}`, 'text/html')
    cleanPage(body)
    return body
  }

  test('takes out what could run, load a page or leave the frame', () => {
    const body = clean(
      '<p onclick="a()">Hi</p><script>b()</script><iframe src="/"></iframe><object data="x"></object>' +
        '<a href="javascript:c()" target="_top">x</a><input autofocus><svg><script>d()</script></svg>',
    )
    expect(body.innerHTML).not.toMatch(/onclick|script|iframe|object|target|autofocus|svg/i)
    expect(body.textContent).toContain('Hi')
  })

  test('leaves crossed and unclosed tags as the browser read them', () => {
    const html = '<h1>A<p>b <strong>c</p><p>d</p>'
    const { body } = new DOMParser().parseFromString(`<!doctype html>${html}`, 'text/html')
    const before = body.innerHTML
    cleanPage(body)
    expect(body.innerHTML).toBe(before)
  })
})

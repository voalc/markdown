/**
 * The `github` dialect: GFM, minus the HTML that github.com removes when it shows a page.
 * GFM (markdown.js) stays as the specification has it; this labels what GitHub's sanitizer would
 * drop, and the GFM writer leaves labelled things out as it does for unsafe HTML.
 *
 * The allowlist follows GitHub's published sanitizer (gjtorikian/html-pipeline,
 * SanitizationFilter), plus <picture>/<source>, which GitHub documents, and `id`/`name`, which it
 * keeps (renamed `user-content-...`) so that links within a page work.
 */

import { decodeForUrl } from '../utils/html-policy.js';

const words = (text) => new Set(text.split(' '));

const TAGS = words(
  'a abbr b bdo blockquote br caption cite code dd del details dfn div dl dt em figcaption figure ' +
    'h1 h2 h3 h4 h5 h6 h7 h8 hr i img ins kbd li mark ol p picture pre q rp rt ruby s samp small ' +
    'source span strike strong sub summary sup table tbody td tfoot th thead time tr tt ul var wbr'
);

/** Allowed on every tag. */
const ATTRIBUTES = words(
  'abbr accept accept-charset accesskey action align alt aria-describedby aria-hidden aria-label ' +
    'aria-labelledby axis border cellpadding cellspacing char charoff charset checked clear cols ' +
    'colspan color compact coords datetime dir disabled enctype for frame headers height hreflang ' +
    'hspace id ismap itemprop label lang maxlength media method multiple name nohref noshade ' +
    'nowrap open progress prompt readonly rel rev role rows rowspan rules scope selected shape ' +
    'size span start summary tabindex target title type usemap valign value vspace width'
);

/** Allowed on one tag only. */
const TAG_ATTRIBUTES = {
  a: words('href'),
  img: words('src longdesc'),
  source: words('srcset'),
  div: words('itemscope itemtype'),
  blockquote: words('cite'),
  del: words('cite'),
  ins: words('cite'),
  q: words('cite'),
};

const ADDRESSES = words('href src srcset longdesc cite');
const PAGE_SCHEMES = words('http https');
const LINK_SCHEMES = words('http https mailto xmpp github-windows github-mac irc ircs');

/** True when GitHub keeps this address: relative, or with a scheme it allows. */
function allowedAddress(tag, name, value) {
  const addresses = decodeForUrl(value ?? '');
  const schemes = tag === 'a' ? LINK_SCHEMES : PAGE_SCHEMES;
  return (name === 'srcset' ? addresses.split(',') : [addresses]).every((address) => {
    // Browsers ignore control characters and spaces around and inside a scheme.
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(address.replace(/[\u0000-\u0020]/g, ''));
    return !scheme || schemes.has(scheme[1].toLowerCase());
  });
}

function keepsAttribute(tag, { n, v }) {
  const name = n.toLowerCase();
  if (!ATTRIBUTES.has(name) && !TAG_ATTRIBUTES[tag]?.has(name)) return false;
  return !ADDRESSES.has(name) || allowedAddress(tag, name, v);
}

/** True when GitHub would remove this element, or one of its attributes. */
export const githubRemoves = (node) =>
  !TAGS.has(node.n) || (node.a ?? []).some((attribute) => !keepsAttribute(node.n, attribute));

/** Label one element's (or HTML <details>'s) attributes; unsafe ones keep their own reason. */
const labelAttributes = (tag, attributes) =>
  attributes.map((attribute) =>
    attribute.u || keepsAttribute(tag, attribute) ? attribute : { ...attribute, u: 'github' }
  );

/** A copy of the tree with what GitHub removes labelled. The tree given is not changed. */
export function forGitHub(value) {
  if (Array.isArray(value)) return value.map(forGitHub);
  if (!value || typeof value !== 'object') return value;
  const copy = Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      key,
      // Attributes are labelled below; they hold no nodes.
      key === 'a' ? child : forGitHub(child),
    ])
  );
  if (copy.t === 'el') {
    if (!TAGS.has(copy.n) && !copy.unsafe) copy.unsafe = 'github';
    if (copy.a) copy.a = labelAttributes(copy.n, copy.a);
  } else if (copy.t === 'details' && copy.a) {
    copy.a = labelAttributes('details', copy.a);
  } else if (copy.t === 'link' && !copy.unsafe && !allowedAddress('a', 'href', copy.url)) {
    copy.unsafe = 'github';
  } else if (copy.t === 'img' && !copy.unsafe && !allowedAddress('img', 'src', copy.url)) {
    copy.unsafe = 'github';
  }
  return copy;
}

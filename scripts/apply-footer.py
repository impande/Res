#!/usr/bin/env python3
"""Put the shared site footer on every content page.

The footer matches the home page's phone footer: About · Privacy · Terms · Refunds · Contact,
an "Enjoying it? Rate us" pill, and a logo + name sign-off. Links a page had in its old
footer beyond those (Templates, Examples, guides…) are kept in a quiet line above, so the
internal links search engines follow are not lost.

Safe to re-run: a page that already has the shared footer gets it rebuilt in place.
Usage:  python3 scripts/apply-footer.py            (from the repo root)
"""
import html, os, re, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'deploy-site')
# utility screens (loading / testimonial / support / test) and the app itself keep their own layout
SKIP = {'index.html', 'p/index.html', 'r/index.html', 't/index.html', 'rate/index.html', 'support.html', 'test.html'}
WA = 'https://wa.me/919309014196?text=Hello%20Resume4U'
STANDARD = {'/', '/about/', '/privacy/', '/terms/', '/refund/', '#'}

CSS = ('<style id="r4fCss">'
 # a soft warm panel instead of a hairline rule
 'html body footer.r4f{display:block;clear:both;box-sizing:border-box;max-width:720px;margin:44px auto calc(16px + env(safe-area-inset-bottom,0px));padding:22px 16px 20px;'
 'background:linear-gradient(180deg,#fffdfa 0%,#fff5ea 100%);border:1px solid #f3e4d1;border-radius:22px;box-shadow:0 18px 36px -30px rgba(154,52,18,.45);color:#6b7280;text-align:center;'
 'font:400 16px/1.4 Inter,"Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;}'
 'html body footer.r4f *{box-sizing:border-box;}'
 'html body footer.r4f a{text-decoration:none;background:none;border:0;box-shadow:none;}'
 'html body footer.r4f nav{display:flex;flex-wrap:wrap;justify-content:center;margin:0 auto;padding:0;background:none;border:0;}'
 'html body footer.r4f .r4f-more{gap:4px 16px;max-width:560px;margin-bottom:12px;}'
 'html body footer.r4f .r4f-more a{display:inline-block;padding:4px 0;font-size:11.5px;font-weight:500;color:#a1978c;}'
 'html body footer.r4f .r4f-links{gap:4px 22px;max-width:420px;}'
 'html body footer.r4f .r4f-links a{display:inline-block;padding:6px 0;font-size:12.8px;font-weight:600;color:#57534e;}'
 'html body footer.r4f a:hover{color:#b45309;}'
 'html body footer.r4f .r4f-rate{display:inline-flex;align-items:center;gap:7px;margin:14px auto 0;padding:7px 14px 7px 13px;border-radius:99px;'
 'background:#fff;border:1px solid #fbd9b4;box-shadow:0 4px 10px -8px rgba(154,52,18,.5);color:#9a3412;font-size:11.5px;font-weight:600;line-height:1.3;}'
 'html body footer.r4f .r4f-rate i{font-style:normal;}'
 'html body footer.r4f .r4f-rate b{font-weight:800;color:#9a3412;}'
 'html body footer.r4f .r4f-rate span{color:#f59e0b;letter-spacing:1px;font-size:12.5px;}'
 'html body footer.r4f .r4f-cp{display:flex;align-items:center;justify-content:center;gap:10px;width:max-content;max-width:100%;margin:22px auto 0;text-align:left;}'
 'html body footer.r4f .r4f-cp img{width:30px;height:30px;border-radius:9px;flex:none;display:block;margin:0;box-shadow:0 6px 14px -8px rgba(180,83,9,.6);}'
 'html body footer.r4f .r4f-bt{display:flex;flex-direction:column;line-height:1.25;}'
 'html body footer.r4f .r4f-bt b{font-size:12.8px;font-weight:800;color:#1c1917;letter-spacing:-.01em;}'
 'html body footer.r4f .r4f-bt b em{font-style:normal;color:#ea580c;}'
 'html body footer.r4f .r4f-bt span{font-size:10.3px;color:#6b7280;}'
 'html body footer.r4f a:focus-visible{outline:2px solid rgba(180,83,9,.45);outline-offset:2px;border-radius:8px;}'
 '@media(min-width:769px){html body footer.r4f .r4f-links a{font-size:13.5px;}html body footer.r4f .r4f-rate{font-size:12.5px;}'
 'html body footer.r4f .r4f-bt b{font-size:14px;}html body footer.r4f .r4f-bt span{font-size:11.5px;}}'
 '@media(max-width:760px){html body footer.r4f{margin-left:12px;margin-right:12px;}}'
 '@media(max-width:340px){html body footer.r4f .r4f-links{gap:4px 14px;}}'
 # dark pages (games, some examples): same layout, light ink
 'html body footer.r4f.r4f-dk{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.1);box-shadow:none;color:rgba(255,255,255,.6);}'
 'html body footer.r4f.r4f-dk .r4f-more a{color:rgba(255,255,255,.42);}'
 'html body footer.r4f.r4f-dk .r4f-links a,html body footer.r4f.r4f-dk .r4f-bt span{color:rgba(255,255,255,.62);}'
 'html body footer.r4f.r4f-dk a:hover{color:#fdba74;}'
 'html body footer.r4f.r4f-dk .r4f-rate{background:rgba(251,146,60,.12);border-color:rgba(251,146,60,.32);box-shadow:none;color:#fdba74;}'
 'html body footer.r4f.r4f-dk .r4f-rate b{color:#fed7aa;}'
 'html body footer.r4f.r4f-dk .r4f-bt b{color:#f5f5f4;}'
 'html body footer.r4f.r4f-dk .r4f-bt b em{color:#fb923c;}'
 '</style>')

# picks the light-ink variant when the page behind the footer is dark
DARK_JS = ('<script data-keep-inline>(function(f){try{for(var e=f.parentElement;e;e=e.parentElement){'
 'var c=getComputedStyle(e).backgroundColor.match(/[\\d.]+/g);if(c&&(c.length<4||+c[3]>.5)){'
 'if(+c[0]*.299+ +c[1]*.587+ +c[2]*.114<110)f.classList.add("r4f-dk");return;}}'
 '}catch(x){}})(document.currentScript.previousElementSibling)</script>')


def footer(extra):
    more = ''
    if extra:
        more = ('<nav class="r4f-more" aria-label="More from Resume For You">'
                + ''.join('<a href="%s">%s</a>' % (html.escape(h, quote=True), t) for h, t in extra) + '</nav>')
    return (CSS + '\n<footer class="r4f">' + more
        + '<nav class="r4f-links" aria-label="Footer"><a href="/about/">About</a><a href="/privacy/">Privacy</a>'
          '<a href="/terms/">Terms</a><a href="/refund/">Refunds</a>'
          '<a href="%s" target="_blank" rel="noopener">Contact</a></nav>' % WA
        + '<a class="r4f-rate" href="/?rate=1"><i>Enjoying it?</i> <b>Rate us</b> <span aria-hidden="true">\u2605\u2605\u2605\u2605\u2605</span></a>'
        + '<a class="r4f-cp" href="/" aria-label="Resume For You home"><img src="/logo-mark.svg?v=4" alt="" width="30" height="30">'
          '<span class="r4f-bt"><b>Resume For <em>You</em></b><span>\u00a9 2026 \u00b7 resume4u.help</span></span></a>'
        + '</footer>' + DARK_JS)


def links_in(block):
    out = []
    for m in re.finditer(r'<a\b([^>]*)>(.*?)</a>', block, re.S):
        h = re.search(r'href\s*=\s*["\']([^"\']*)["\']', m.group(1))
        href = h.group(1).strip() if h else ''
        text = re.sub(r'\s+', ' ', m.group(2)).strip()
        if not href or href in STANDARD or 'wa.me' in href or href.startswith('mailto:') or href.startswith('/?rate'):
            continue
        if (href, text) not in out:
            out.append((href, text))
    return out


def apply(path):
    s = open(path, encoding='utf-8').read()
    s0 = s
    extra = []
    # earlier run: rebuild from the shared footer's own extra links
    s = re.sub(r'<style id="r4fCss">.*?</style>\s*', '', s, flags=re.S)
    s = re.sub(r'(</footer>)<script data-keep-inline>\(function\(f\)\{try\{for\(var e=f\.parentElement.*?</script>', r'\1', s, flags=re.S)
    m = re.search(r'<footer class="r4f">.*?</footer>', s, re.S)
    if m:
        extra = links_in(re.search(r'<nav class="r4f-more".*?</nav>', m.group(0), re.S).group(0)) if 'r4f-more' in m.group(0) else []
        s = s[:m.start()] + '\0R4F\0' + s[m.end():]
    else:
        # old page footers (one or two per page): collect their extra links, keep the first spot, drop the rest
        olds = list(re.finditer(r'<footer\b[^>]*>.*?</footer>', s, re.S))
        for o in olds:
            for l in links_in(o.group(0)):
                if l not in extra:
                    extra.append(l)
        for o in reversed(olds):
            s = s[:o.start()] + ('\0R4F\0' if o is olds[0] else '') + s[o.end():]
        if not olds:
            i = s.lower().rfind('</body>')
            if i < 0:
                return 'no </body>'
            s = s[:i] + '\0R4F\0\n' + s[i:]
    s = s.replace('\0R4F\0', footer(extra))
    if s != s0:
        open(path, 'w', encoding='utf-8').write(s)
        return 'updated (%d extra links)' % len(extra)
    return 'unchanged'


def main():
    n = 0
    for dp, _, fs in os.walk(ROOT):
        for f in fs:
            if not f.endswith('.html'):
                continue
            p = os.path.join(dp, f)
            rel = os.path.relpath(p, ROOT).replace(os.sep, '/')
            if rel in SKIP or rel.startswith('netlify/') or rel.startswith('node_modules/'):
                continue
            r = apply(p); n += 1
            if '-v' in sys.argv:
                print(rel, r)
    print('pages:', n)


if __name__ == '__main__':
    main()

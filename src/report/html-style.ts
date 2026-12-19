/** Static print and screen stylesheet. No interpolation or CSS functions. */
export const REPORT_CSS = `
* { box-sizing: border-box }
html { background: #fcfbf7; color: #172f32; font: 100%/1.55 system-ui, sans-serif }
body { margin: 0 auto; max-width: 72rem; padding: 0 5% 3rem; overflow-wrap: anywhere }
header { border-top: .5rem solid #a03717; padding: 2rem 0 1rem }
header p, footer { font-family: ui-monospace, monospace; font-weight: bold; color: #70412b }
h1, h2, h3, h4 { line-height: 1.24; margin: 1.6rem 0 .6rem; break-after: avoid }
h1, h2 { font-family: Georgia, serif; font-weight: normal }
h1 { margin-top: .25rem; font-size: 2.45rem }
h2 { margin-top: 0; font-size: 2rem }
h3 { font-size: 1.25rem }
h4 { font-size: 1.1rem }
p { max-width: 70ch; margin: .6rem 0 }
nav ol { display: flex; flex-wrap: wrap; column-gap: 2.75rem; row-gap: .35rem }
a { color: #035e67; text-decoration-thickness: .09em; text-underline-offset: .21em }
a:hover { color: #942d10; text-decoration-thickness: .16em }
a:focus { background: #ffe3a2; color: #172f32; outline: .18rem solid #172f32; outline-offset: .14rem }
:target { border-left: .25rem solid #a03717; padding-left: .7rem; scroll-margin-top: 1rem }
main > section, footer { margin-top: 2rem; padding-top: 1.2rem; border-top: .15rem solid #172f32 }
main > section > a { display: inline-block; margin-bottom: 1rem }
ul, ol { margin: .25rem 0 .75rem; padding-left: 1.45rem }
li { padding: .15rem 0 }
li::marker { color: #894126; font-weight: bold }
dl { margin: .75rem 0 }
dt { font-weight: 600; color: #405859; break-after: avoid }
dd { margin: 0 0 .6rem }
em { color: #506264 }
code { white-space: pre-wrap; font-size: .95em }
[data-slot] { white-space: break-spaces; unicode-bidi: isolate }
.notice { padding: 1rem; border-left: .28rem solid #a03717; background: #f8eddf }
#s1 > ul > li, .cells > li, #s7 ol > li { border-top: 1px solid #c8d1ca; padding: .55rem 0 }
#s6 h3, #s7 h3 { border-top: 1px solid #405859; padding-top: 1rem; margin-top: 2rem }
.cells { padding-left: 1.45rem }
#s7 code { display: block; padding: .8rem; background: #e8efeb; color: #153f41 }
@media (min-width: 48rem) {
  h1 { font-size: 3.75rem }
  h2 { font-size: 2.5rem }
  dl { display: grid; grid-template-columns: 31% 66%; column-gap: 3% }
  dt, dd { min-width: 0; padding: .25rem 0; margin: 0 }
  dd > ul { margin: 0 }
  dd dl { display: block }
}
@media (min-width: 64rem) {
  .cells > li { display: grid; grid-template-columns: 12% 42% 42%; column-gap: 2%; align-items: start }
  .cells dl { margin: 0; font-size: .95rem }
  .cells dt, .cells dd { padding-top: 0; padding-bottom: .45rem }
}
@media print {
  html { background: white; color: black; font-size: 10pt }
  body { max-width: none; padding: 0 }
  header { padding: .5rem 0 }
  nav, main > section > a, #s1 > p > a { display: none }
  h1 { font-size: 22pt }
  h2 { font-size: 18pt }
  a { color: black }
  main > section, #s6 h3, #s7 h3 { margin-top: 1rem }
  #s1 > ul > li, .cells > li, #s7 ul > li { break-inside: avoid }
  dl { display: block }
  dd { margin-left: 1rem }
}
`;

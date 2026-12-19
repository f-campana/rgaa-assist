/** Static screen and print rules, stored inline for offline reading. */
export const REPORT_CSS = `
* { box-sizing: border-box; min-width: 0 }
html { background: #fffefa; color: #172f2b; font: 106.25%/1.53 "Avenir Next","Segoe UI","Noto Sans",Arial,sans-serif; scroll-padding-top: 1.2rem }
body,h1,h2,h3,h4,p,ol,ul,dl,dd,pre { margin: 0 }
body { overflow-wrap: anywhere; font-variant-numeric: tabular-nums }
ol,ul { padding-left: 1.25rem }
h1,h2,h3,h4 { line-height: 1.19; font-weight: 650; letter-spacing: -.025em }
h1 { font-size: 2.08rem; text-wrap: balance; color: #fffffa }
h2 { font-size: 1.62rem; color: #113d35 }
h3 { font-size: 1.28rem }
h4 { font-size: 1.06rem }
strong { font-weight: 650 }
code,pre { font: .9em/1.58 "SFMono-Regular",Consolas,"Liberation Mono",monospace }
[data-slot] { white-space: break-spaces; unicode-bidi: isolate }
pre { white-space: break-spaces; overflow-wrap: anywhere }
pre code { font-size: 1em }
a { color: #125c51; text-decoration-thickness: .075em; text-underline-offset: .2em }
a:hover { color: #092e27; text-decoration-thickness: .135em; text-decoration-line: underline }
a:focus-visible,summary:focus-visible { color: #122e27; background: #ffdf71; outline: .17rem solid #1a352f; outline-offset: .14rem; border-radius: .1rem; text-decoration: none }
header a:focus-visible { background: #ffdf71; color: #122e27; outline-color: white }
.vh,.skip { position:absolute; width:1px; height:1px; overflow:hidden; padding:0; margin:-1px; white-space: nowrap; border:0 }
.skip:focus { display: block; position: fixed; z-index: 20; top: .8rem; left: .8rem; width: auto; height: auto; padding: .6rem 1rem; white-space: normal; margin:0 }
.printOnly { display: none }
.frame { max-width: 73rem; width: 90%; margin-inline: auto }
header { background: #113f37; color:#f8fffa; padding: 1.34rem 0 1.85rem }
.signature,.signature p,.brand,.stamp { display:flex; align-items:center; flex-wrap:wrap }
.signature { justify-content:space-between; gap:.65rem; margin-bottom:1.55rem }
.brand { font-size:1.01rem; letter-spacing:-.03em; font-weight:700; gap:.57rem }
.mark { display:inline-flex; align-items:flex-end; gap:.14rem; height:1.1rem }
.mark span { width:.24rem; height:.85rem; background:#b4d7bf }
.mark span + span { height:1.08rem; background:#fffefa }
.mark span + span + span { height:.64rem; background:#e9bb78 }
.category { padding-left:.92rem; margin-left:.92rem; border-left:1px solid #769e91; font-size:.84rem; color:#e0ede6; letter-spacing:.015em }
.stamp { font-size:.8rem; letter-spacing:.025em; color:#d5e7db; gap:.8rem }
.sep { color:#aac7b8 }
.warning { font-size:.9rem; line-height:1.5; max-width:58rem; color:#e2eee8; margin-top:.68rem; text-wrap: pretty }
.tabs { border-bottom:1px solid #cad6ce; background:#fffefa }
.tabs ul { padding:0; display:flex; flex-wrap:wrap; list-style:none; gap:0 1.8rem; align-items:stretch }
.tabs a { display:block; font-size:.87rem; font-weight:600; padding:.94rem 0; color:#214940; text-decoration:none }
.tabs a:hover { text-decoration:underline }
.tabs a:focus-visible { outline-offset:-.15rem }
.desk { display:grid; grid-template-columns: 1.46fr 1fr; gap:7.3%; padding:2.55rem 0 3rem }
.decision,.scopeLine { margin-top:.51rem; font-size:.97rem; color:#455a54 }
.sessionLine,.notice { margin:.48rem 0; font-size:.88rem; font-weight:600; color:#75461b }
.decision a { font-size:.84rem; margin-left:.36rem }
.routeGroup { margin-top:1.34rem }
.route { display:flex; align-items:center; gap:1.1rem; padding:.82rem .8rem .82rem 0; border-top:1px solid #d5ded6; text-decoration:none; font-size:1rem; color:#133f35 }
.routeName { flex:1; font-weight:600 }
.route strong { font-size:1.12rem; font-weight:650 }
.route:hover { color:#092e27; background:#f1f5ee; text-decoration:none }
.route:hover .routeName { text-decoration:underline }
.rowHint { display:block; font-weight:450; font-size:.82rem; margin-top:.03rem }
.faultRoute { border-top:1px solid #dbbab4; border-bottom:1px solid #dbbab4; border-left:.22rem solid #a13224; padding-left:.88rem; background:#fff6f1; color:#852618; margin-top:1.2rem }
.faultRoute:hover { background:#fae9df; color:#79251c }
.primaryRoute { border-top:2px solid #194c41; color:#133f35 }
.primaryRoute strong,.ntRoute strong,.faultRoute strong { font-size:1.32rem }
.reasonRoute { margin-left:.08rem; border-left:.13rem solid #d1a353; padding:.7rem .8rem .7rem 1.14rem; font-size:.94rem; background:#faf6eb; color:#543e16; border-top:1px solid #e6decb }
.reasonRoute .routeName { font-weight:500 }
.reasonRoute:hover { background:#f6edda; color:#3e2d0b }
.reasonRoute strong { font-weight:600; font-size:1rem }
.ntRoute { border-bottom:1px solid #b5c3bb }
.units,.hint { font-size:.84rem; color:#4b615b; line-height:1.55; margin-top:.85rem; max-width:47rem }
.scope { border-left:1px solid #d5ded6; padding-left:2.35rem }
.journey { margin-top:1.42rem }
.procTitle { color:#38584f; font-size:.76rem; font-weight:700; text-transform:uppercase; letter-spacing:.075em; margin-bottom:.86rem }
.stepMap { list-style:none; padding:0 }
.stepMap li { display:flex; gap:1rem; align-items:flex-start; margin-left:.8rem; padding-bottom:.9rem; border-left:1px solid #a6bfb0 }
.stepMap li:last-child,.separate li { border-left-color:transparent }
.stepMap li:last-child { padding-bottom:0 }
.pin { font-size:.72rem; display:inline-flex; flex:0 0 1.85rem; height:1.85rem; align-items:center; justify-content:center; border-radius:50%; margin-left:-.95rem; background:#e3ede6; color:#153e33; border:1px solid #94b5a3; font-weight:650 }
.stepMap section { flex:1 }
.mapName { display:flex; flex-wrap:wrap; align-items:center; gap:.15rem .9rem; justify-content:space-between; font-weight:650 }
.mapName a { text-decoration:underline; text-decoration-color:#8eaea4 }
.mapName a:hover { text-decoration-color:#1d4437 }
.stateNames,.mapMissing p { color:#51645e; font-size:.88rem; line-height:1.55 }
.related { margin-top:.26rem; font-size:.86rem; line-height:1.55; color:#38573f }
.related strong { margin-right:.33rem; font-weight:580 }
.related a { font-weight:570; color:#17584c }
.related a:hover { color:#0d3d34 }
.pageEffect { padding:.64rem .8rem; border-left:.18rem solid #317963; margin:.64rem 0 1.12rem; background:#ecf4ef; font-size:.95rem }
.fromTo { font-size:.86rem; color:#46594f; font-weight:600; padding:.46rem .38rem 0 }
.mapMissing .pin { background:#fffefa; border:1px dashed #6d8078 }
.mapMissing { color:#51645e }
.warn { color:#79450f; font-weight:600 }
.faultLink,.failText { color:#962a1a; font-weight:650 }
.mapName .faultLink { text-decoration:underline; font-size:.9rem }
.gapList { display:flex; flex-wrap:wrap; gap:.4rem 1.12rem; border-top:1px solid #cbd6ce; margin-top:1.14rem; padding-top:.85rem }
.smallLink,.subLink,.backTop,.resume { display:inline-flex; align-items:center; gap:.6rem; font-weight:550; font-size:.87rem }
.smallLink { padding:.11rem 0 }
.jump,.chev,.up { display:inline-block; width:.45rem; height:.45rem; border-right:.11rem solid currentColor; border-bottom:.11rem solid currentColor; rotate:-45deg; flex:0 0 .45rem; margin-right:.13rem }
.chev { margin:.12rem .22rem .12rem .07rem }
.up { rotate:-135deg; margin-top:.18rem }
details[open] > summary > .chev { rotate:45deg; margin-top:-.15rem }
.backTop,.resume { font-size:.83rem }
summary { display:flex; align-items:center; gap:.83rem; cursor:pointer; padding:1.02rem .84rem; list-style:none; color:#114e43 }
summary::-webkit-details-marker { display:none }
summary:hover { background:#eaf1ea }
summary strong { font-size:1.02rem }
details { border-bottom:1px solid #cfdad1 }
.measure { margin-left:auto; font-size:.89rem; color:#405850; display:inline-flex; align-items:center; justify-content:end; gap:.7rem; flex-wrap:wrap }
details[open] > summary { background:#e6eee6; color:#113d35 }
summary:focus-visible,details[open] > summary:focus-visible { background:#ffdf71 }
.mapFold { margin-top:1rem; border-top:1px solid #ccd9d0 }
.mapFold summary { padding-inline:.25rem; font-weight:600; font-size:.92rem }
.mapFold[open] { padding-bottom:1.2rem }
.chapter { border-top:1.5px solid #547870; padding:2.2rem 0 3rem }
.chapterHead,.faultTitle,.cellHead,.smallHead,.tgtHead,.footNav,.resultLine,.recordFoot,.testHeading,footer { display:flex; align-items:baseline; flex-wrap:wrap; gap:.42rem 1rem }
.chapterHead,.faultTitle,.cellHead,.smallHead,.tgtHead,footer { justify-content:space-between }
.chapterHead { margin:0 0 .72rem }
.lead { max-width:48rem; margin-bottom:1.45rem; color:#455a54; font-size:.98rem }
.footNav { align-items:center; font-size:.9rem; padding:.84rem 0; margin:.65rem 0 0 }
.footNav .backTop { margin-left:auto }
.shortcuts,.cellLinks { display:flex; flex-wrap:wrap; align-items:center; list-style:none; padding:0; gap:.45rem 1.25rem }
.shortcuts { padding:.75rem 0 1rem; font-size:.9rem }
.shortcuts a,.cellLinks a { display:inline-block; padding:.12rem 0 }
.taskContent { padding:1.25rem 1rem 1.3rem }
.taskContent > h3 { margin:.08rem 0 .6rem }
.taskContent > p { font-size:.94rem; margin-bottom:1rem }
.taskContent code,.gaps code,.legendList code { color:#475e57 }
.taskTarget summary { padding-left:1rem }
.taskPanel { padding:1.4rem 1rem .7rem; background:#fdfdfa }
.eyebrow { text-transform:uppercase; font-weight:700; color:#386158; font-size:.75rem; letter-spacing:.08em }
.targetHeader h4 { font-size:1.5rem; margin:.36rem 0 .65rem }
.taskStart { font-size:.93rem; margin-top:.6rem; font-weight:550 }
.switcher { border:0; margin:.64rem 0 }
.switcher > summary { padding:.28rem .22rem .28rem .04rem; font-size:.87rem; font-weight:600; display:inline-flex }
.byTarget { margin:.6rem 0; font-size:.91rem; line-height:1.95 }
.questions { margin:1.15rem 0 1.5rem }
.smallHead { padding:.6rem .88rem; font-size:.91rem; background:#e5eee7; color:#23493c }
.questions > ol,.testList { list-style:none; padding:0 }
.assignment { border-bottom:1px solid #d7dfd8 }
.assignment > section { display:grid; grid-template-columns: 9.8rem 1fr; align-items:start; gap:1.05rem; padding:1.15rem .75rem }
.taskRef { display:flex; flex-wrap:wrap; flex-direction:column; align-items:start; gap:.35rem; padding:.1rem 0; text-decoration:none; font-weight:600 }
.taskRef .jump { margin-left:.5rem }
.taskRef > span { font-size:.86rem; text-decoration: underline; text-underline-offset:.2em }
.taskRef > strong { font-size:1.1rem }
.taskRef:hover { text-decoration:none }
.question,.quoted,.critName { font-family:Georgia,"Iowan Old Style",Cambria,serif; font-size:1.065rem; line-height:1.52; color:#233b34 }
.question { max-width:49rem }
.question ul { margin-top:.42rem }
.question li { margin-bottom:.2rem }
.question code { font-size:.84em }
.assignment:target,.testRow:target,.faultState:target { background:#fff5d5; outline:.13rem solid #8a641c; outline-offset:-.05rem }
.taskPanel:target .targetHeader,.pagePanel:target h3 { padding-left:.88rem; border-left:.24rem solid #b18739 }

.faultBlock { border-top:1px solid #c9d6cd; display:grid; grid-template-columns: 1fr 3.1fr; gap:1.55rem; padding:1.58rem .82rem 1rem }
.faultBlock:target,.cell:target { outline:2px solid #236453; outline-offset:.12rem }
.faultTitle { display:block }
.faultTitle h3 { font-size:1.1rem; line-height:1.42; color:#922817 }
.faultTitle p { margin-top:.4rem; color:#52655e; font-size:.88rem }
.dot { color:#71877c }
.faultCopy > .quoted { font-size:1.24rem; max-width:42rem; line-height:1.36; margin-bottom:1.1rem }
.faultState { margin-top:1rem }
.stateKey,.locator { margin-bottom:.28rem; font-size:.88rem; color:#40564f }
.obNote { font-size:.98rem; font-weight:600 }
.observation { margin:.7rem 0; padding:.1rem 0 .4rem; border-bottom:1px solid #dfe5dc }
.checkHeading { margin:.1rem 0 .35rem; font-size:.85rem; color:#385249; display:flex; flex-wrap:wrap; gap:.3rem .6rem; align-items:baseline }
.checkHeading strong { font-weight:600 }
.evidenceMeta { margin:.25rem 0; color:#4b615b; font-size:.81rem }
.evidence + .evidence { padding-top:.56rem; border-top:1px dashed #c9d6cd }
.observation > .records > summary { font-size:.82rem }
.evidence { margin:.42rem 0 .65rem }
.evidence pre { background:#eff3ef; color:#142f27; padding:.78rem .93rem; margin:.48rem 0; border-left:.18rem solid #6c9484 }
.faultState pre { background:#f9f2ee; border-color:#a93825 }
.locator code { color:#1e3b32; font-size:.94em }
.records { border-bottom:0; font-size:.86rem }
.records summary { display:inline-flex; gap:.48rem; padding:.28rem .3rem .28rem .12rem; font-weight:600; text-decoration:underline; text-underline-offset:.18rem }
.records .chev { width:.34rem; height:.34rem; flex-basis:.34rem }
.records[open] { background:#f3f5ef; padding:0 .72rem .48rem }
.impact { margin-top:1.05rem; background:#e9f1ea; padding:.85rem 1rem; font-size:.94rem; border-left:3px solid #477860 }
.impact strong { color:#20483a }
.impact p + p { margin-top:.15rem }
.pagePanel { padding:1.4rem 1.15rem .6rem }
.pagePanel h3 { margin:.18rem 0 .55rem }
.belongs { color:#40574d }
.pageContents,.scopeGrid { display:grid; grid-template-columns:1fr 1fr; gap:2.55rem; margin:1.25rem 0 .55rem }
.pageContents h4 { margin:0 0 .5rem; font-weight:650 }
.pageTarget { padding:0 0 1.25rem }
.pageTarget + .pageTarget { border-top:1px solid #cdd9cf; padding-top:.95rem }
.pageTarget ul { list-style:none; padding:0 }
.pageTarget li { margin:.3rem 0 }
.pageTarget a { font-size:.92rem }
.pageTarget .jump { margin-left:.5rem }
.localFaults { margin-top:.86rem }
.localFaults strong { margin-right:.6rem }
.localFaults .jump { margin-left:.36rem }
.extra { margin-top:.65rem; color:#42584e }
.extra a { color:#42584e; font-size:.83rem }
.minor summary { padding:.64rem .35rem; gap:.6rem; font-size:.92rem }
.cellLinks { gap:.36rem .9rem; font-size:.92rem; font-weight:550; padding:.4rem .24rem .86rem }
.cellLinks a { padding:.12rem .22rem }
.key { display:flex; flex-wrap:wrap; gap:.54rem .81rem; margin:1.18rem 0 }
.tag { display:inline-block; font:600 .81rem/1.35 "Avenir Next","Segoe UI","Noto Sans",Arial,sans-serif; text-transform:none; letter-spacing:0; padding:.13rem .38rem; border-radius:.18rem; border:1px solid transparent }
.tag.review { color:#653e07; background:#fff0c9; border-color:#b68734 }
.tag.nt { background:#fffefa; color:#46594f; border:1px dashed #617468 }
.tag.fail { background:#a12e21; color:white }
.tag.pass { color:#234873; background:#e1edf9 }
.tag.na { color:#45554d; background:#e9eee9 }
.themeName { display:flex; gap:1rem; align-items:baseline }
.themeName > span { font-size:.86rem; color:#4c645a; font-weight:550 }
.themeName strong { font-size:1.075rem }
.tallies { flex:1 0 34%; margin-left:auto; display:flex; flex-wrap:wrap; gap:.22rem 1rem; justify-content:flex-end; color:#455950; font-size:.84rem }
.changed { flex-basis:100%; text-align:right; font-size:.81rem; color:#3e5b51 }
.changed strong { font-size:inherit; color:#912d16 }
.changed.paired { color:#2f5147; line-height:1.5 }
.changed.paired strong { color:#1e463c }
.sum-fail { color:#a02b1b; font-weight:650 }
.sum-review { color:#774807; font-weight:600 }
.criteria { padding:.15rem 0 .6rem 1.12rem }
.criterion:last-child { border-bottom:0 }
.criterion > summary { padding:.93rem .92rem }
.critName { display:grid; grid-template-columns:3rem 1fr; flex:2 1 36rem; gap:.32rem }
.critName strong { font:600 .92rem/1.58 "Avenir Next","Segoe UI",sans-serif; color:#264f40 }
.criterion > summary .tallies { flex-basis:28%; max-width:19rem }
.cells { padding:0 .65rem }
.cell { margin:.6rem 0; padding:1rem 1.03rem .64rem; background:#f4f6f1 }
.cellHead { font-size:.99rem; font-weight:500; margin:0 0 .6rem }
.cellHead > span { font-size:.88rem; color:#40594d }
.twoResults { display:flex; gap:1rem 1.7rem; margin:.7rem 0 }
.twoResults > section { flex:1; font-size:.92rem }
.resultLine { margin:0 0 .45rem; align-items:center; gap:.28rem .65rem }
.collective { border-left:2px solid #779984; padding-left:1rem }
.cross { font-size:.86rem; margin-top:.56rem; line-height:1.95 }
.combined,.where { margin-top:.6rem; font-size:.88rem }
.cross > strong { display:block; line-height:1.5; margin:.71rem 0 .12rem }
.cross .tag { font-size:.76rem; background:transparent; color:#233b34; border:1px solid #8a9e90 }
.cross .nt { border-style:dashed }
.testGroup { border-top:1px solid #d2ded2 }
.testGroup > summary { padding:.65rem .32rem }
.testGroup > summary strong { font-size:.93rem }
.testGroup > summary span { font-size:.87rem }
.targetOut { background:#fffefa; padding:.92rem .83rem .3rem }
.targetOut + .targetOut { border-top:1px solid #aebfb4 }
.tgtHead { align-items:center }
.testRow { border-top:1px solid #d2dcd2; padding:.9rem .62rem; font-size:.94rem }
.testHeading { align-items:baseline; gap:.5rem .85rem }
.testHeading > span:last-child { flex:1 1 16rem }
.recordFoot { align-items:center; justify-content:space-between; margin-top:.45rem; font-size:.88rem }
.recordFoot details[open] { flex-basis:100% }
.arrival { display:none }
.arrival.empty,:target > .arrival { display:block; margin-bottom:.56rem; font-weight:550; color:#304c40 }
.assignment:target > .arrival { margin:0; padding:.7rem .75rem 0; font-size:.88rem }
.returnHome { margin:.85rem 0 .24rem; background:#fffefa; font-size:.86rem; padding:.95rem 1rem .25rem; border-left:2px solid #9db4a6 }
.returnHome > p { line-height:1.45 }
.returnGroup { display:flex; flex-wrap:wrap; align-items:baseline; gap:.3rem 1rem; margin-top:.55rem; padding-top:.65rem; border-top:1px solid #d1dcd4 }
.returnGroup > p { flex:1 1 9rem }
.returnGroup > section { flex:1 1 12rem }
.returnGroup .cellLinks { font-size:.84rem; padding:.2rem 0 .62rem; gap:.21rem .65rem }
dl { display:grid; grid-template-columns: 1fr 1.8fr; font-size:.91rem; gap:.43rem .95rem; margin:.65rem 0; padding-left:0 }
dt { color:#455d51 }
dd { font-weight:500 }
dd ul,.limits { padding-left:1.2rem }
dd li,.limits li { margin:.22rem 0 }
.scopeGrid h3,.gaps h4,#s1 h3,#s2 h3,.appendix h3,.appendix h4 { margin:1.15rem 0 .64rem }
.scopeGrid > section > h3:first-child { margin-top:0 }
.gaps ul { padding:0; list-style:none }
.gaps p { font-size:.95rem }
.gaps code { font-size:.8rem }
.gaps li:target,.gaps section:target,.technical section:target,.technical li:target { padding:.65rem; background:#fff3d3; outline:2px solid #8e681e }
.limits { font-size:.95rem }
.technical { padding:1.08rem 1rem 1.1rem }
.technical > section { padding-bottom:1.05rem; border-top:1px solid #ccd8ce }
.technical > section:first-child { border-top:0 }
.technical dl,.legendList { max-width:54rem }
.technical li::marker { color:#527467 }
#s2 > p { max-width:53rem; margin:.35rem 0 }
.technical ul { padding-left:1.13rem }
footer { border-top:1px solid #cad6cc; color:#40574f; font-size:.82rem; padding:1.2rem 0 2.45rem }

@media (max-width: 77rem) {
  .tabs ul { gap:0 1.24rem }
  .tabs a { font-size:.84rem }
  .desk { gap:4.3% }
  .scope { padding-left:1.75rem }
}
@media (max-width: 69rem) {
  .tabs ul { padding:.44rem 0; gap:0 1.2rem }
  .tabs a { padding:.32rem 0 }
  .desk { grid-template-columns: 1.33fr 1fr; gap:3.3% }
  .scope { padding-left:1.25rem }
  .pageContents,.scopeGrid { gap:1.52rem }
  .criterion > summary { align-items:flex-start }
  .criterion > summary .chev { margin-top:.54rem }
  .tallies { flex-basis:39% }
  .critName { grid-template-columns:2.48rem 1fr }
  .faultBlock { grid-template-columns:1fr 2.45fr }
}
@media (max-width: 52rem) {
  .changed { text-align:left }
  .taskGroup .measure { gap:.15rem .65rem }
  html { font-size:100% }
  .frame { width:91% }
  .desk { display:block; padding:2.04rem 0 2.1rem }
  .scope { margin:2rem 0 0; padding:1.6rem 0 0; border-top:1px solid #76968a; border-left:0 }
  .gapList { gap:.45rem 1rem }
  .chapter { padding:1.88rem 0 2rem }
  .signature { margin-bottom:1.1rem }
  h1 { font-size:1.82rem }
  h2 { font-size:1.48rem }
  .theme > summary,.criterion > summary,.pageSheet > summary,.taskGroup > summary,.taskTarget > summary,.testGroup > summary { flex-wrap:wrap; align-items:flex-start; gap:.3rem .66rem; padding:.82rem .5rem }
  .chev, .criterion > summary .chev { margin-top:.51rem }
  .themeName,.critName,.pageSheet > summary > strong,.taskGroup > summary > strong,.taskTarget > summary > strong,.testGroup > summary > strong { flex:1 1 77% }
  .critName { display:block }
  .critName strong { margin-right:.48rem }
  .tallies,.criterion > summary .tallies,.measure { flex:1 1 100%; max-width:none; justify-content:start; margin-left:1.44rem }
  .testGroup summary { flex-wrap: wrap }
  .testGroup summary > span { margin-right:.5rem }
  .taskContent { padding:1rem .25rem }
  .taskPanel,.pagePanel { padding:1rem .2rem .55rem }
  .assignment > section { grid-template-columns:8rem 1fr; gap:.4rem; padding:1rem .3rem }
  .faultBlock,.scopeGrid,.pageContents { display:block }
  .pageContents > section + section { margin-top:1rem }
  .scopeGrid > section + section { margin-top:1.5rem }
  .faultTitle { margin:0 0 .4rem; display:flex }
  .criteria { padding:0 0 .1rem .24rem }
  .cells { padding:0 .25rem }
  .cell { padding:.9rem .65rem }
  .twoResults { display:block }
  .collective { margin:.82rem 0 .3rem; padding-left:.72rem }
  .assignment:target > .arrival { margin:0; padding:.7rem .75rem 0; font-size:.88rem }
.returnHome { padding:.65rem .62rem 0 }
  .targetOut,.testRow,.technical { padding:.6rem .33rem }
  .returnGroup { display:block }
  .faultBlock { padding:1.25rem .26rem .65rem }
  .assignment .jump { margin-left:.36rem }
}
@media (max-width: 35rem) {
  header { padding:1rem 0 1.22rem }
  h1 { font-size:1.58rem }
  h2 { font-size:1.33rem }
  h3 { font-size:1.16rem }
  .signature { gap:.32rem }
  .category { font-size:.8rem; padding-left:.61rem; margin-left:.64rem }
  .stamp { font-size:.77rem; gap:.6rem }
  .warning { font-size:.86rem }
  .tabs ul { gap:0 .98rem; padding:.35rem 0 }
  .tabs a { font-size:.84rem; padding:.27rem 0 }
  .route { padding:.73rem .48rem .73rem 0; gap:.6rem }
  .reasonRoute,.faultRoute { padding-left:.62rem }
  .reasonRoute { font-size:.9rem }
  .assignment > section { display:block; padding:.88rem .35rem }
  .taskRef { flex-direction:row; gap:.27rem .66rem; margin-bottom:.38rem; align-items:baseline }
  .taskRef > span { font-size:.92rem }
  .backTop { font-size:.8rem }
  .chapterHead { gap:.38rem .66rem }
  .question,.quoted,.critName { font-size:1rem }
  .question li { margin-bottom:.24rem }
  .chapter .lead { font-size:.94rem }
  .chapter { padding-bottom:1.7rem }
  dl { display:block }
  dt { margin-top:.7rem; font-size:.88rem }
  dd { margin-top:.08rem }
  .scopeLine { font-size:.92rem }
  .footNav .backTop { margin-left:0 }
  .technical dl,.minor summary,.recordFoot,.testRow { font-size:.91rem }
  .legendList { font-size:.92rem }
}
@media print {
  html,body { background:white; color:black; font-size:10.5pt }
  header { padding:.6rem 0 1.1rem; border-bottom:2pt solid #113f37 }
  header,header .frame,header h1,header .category,header .stamp,header .warning,.sep { color:black; background:white }
  .printOnly { display:block; margin-top:.55rem; font-weight:650 }
  .tabs,.skip,.up,.backTop,.resume,.footNav,.jump,.shortcuts,.chev,.mark { display:none }
  .frame { width:100%; max-width:none }
  .chapter,.desk { padding:1.3rem 0 }
  .desk,.twoResults,.pageContents,.scopeGrid,.faultBlock { display:block }
  .scope { border:0; padding:0; margin-top:1.05rem }
  .tag,.tag.fail,.tag.pass,.tag.review,.tag.nt,.tag.na { border:1px solid black; background:white; color:black }
  .tag.nt { border-style:dashed }
  .related,.related a,.fromTo { color:black }
  .pageEffect { background:white; border-color:black }
  .mapMissing .pin { border-style:dashed }
  a,.route,.tag { color:black; text-decoration:none }
  .taskPanel,.taskContent,.cell { padding:.5rem }
  h1,h2,h3,h4,summary,.chapterHead,.smallHead,.targetHeader { break-after:avoid }
  .evidence,.assignment,.cellHead,.resultLine,.testHeading { break-inside:avoid }
  .assignment > section { grid-template-columns: 8rem 1fr }
  .testRow,.faultState { break-inside:auto }
  .collective { margin:.75rem 0 }
  summary { padding:.6rem .3rem }
}
`;

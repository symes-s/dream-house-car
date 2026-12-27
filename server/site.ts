/**
 * The public website (decision 0028): the front page, /privacy, and the look the parents' pages share.
 * The front page reads from the top of the game to the bottom: sky, grass, then underground. The art in public/site/
 * is the game's own. Plain server-made HTML; one script, public/site/ride.js, drives the car as you scroll (decision 0030).
 * Without the script it is an ordinary page with the same words and buttons.
 *
 * Server-only: `.ts` import extensions and erasable TypeScript only.
 */
import { esc } from './admin-html.ts';

const HAND = '"Chalkboard SE","Comic Neue","Comic Sans MS",cursive';
const BASE = `
:root{--ink:#2b2350;--sky:#bfe6f5;--pale:#eef8fc;--grass:#3f8f3a;--dirt:#5b4032;--deep:#241a3d;--pink:#d6257e;--sun:#ffd94a}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;color:var(--ink);background:var(--pale);font:18px/1.55 "Avenir Next",Avenir,"Segoe UI",system-ui,sans-serif}
h1,h2,h3{font-family:${HAND};line-height:1.15;text-wrap:balance;margin:0}p{margin:0 0 1em;max-width:62ch}img{display:block;max-width:100%;height:auto}
a{color:inherit;text-underline-offset:.2em}a:focus-visible,button:focus-visible,input:focus-visible{outline:4px solid var(--pink);outline-offset:3px}
.button,button{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:8px 22px;border:3px solid var(--ink);border-radius:14px 18px 13px 20px;background:#fff;color:var(--ink);font:700 18px/1.2 ${HAND};text-decoration:none;cursor:pointer}
.button.main,button.main{background:var(--sun)}.button:active,button:active{transform:translateY(2px)}
`;
const ACCOUNT = `${BASE}
header{background:var(--sky);padding:18px 20px 0;overflow:hidden}header a{display:inline-block;font:700 24px/1.2 ${HAND};text-decoration:none}
header div{max-width:760px;margin:0 auto;display:flex;justify-content:space-between;align-items:flex-end;gap:16px}header a{padding-bottom:20px}header img{width:170px;margin-bottom:-3px}
.grass{height:30px;background:url(/site/ground.webp) 0 0/150px 60px repeat-x}
main{max-width:760px;margin:0 auto;padding:32px 20px 80px}h1{font-size:clamp(30px,6vw,42px);margin-bottom:.5em}h2{font-size:25px;margin:1.9em 0 .5em}
.sheet{background:#fff;border:3px solid var(--ink);border-radius:18px 14px 20px 13px;padding:22px;margin:20px 0}.sheet h2{margin-top:0}.knock{background:#fff6cf}
.field{display:block;font-weight:600;margin:0 0 18px}.field input{display:block;width:100%;max-width:440px;min-height:52px;margin-top:6px;padding:8px 14px;border:2px solid var(--ink);border-radius:10px;background:#fff;color:var(--ink);font:inherit;font-weight:400}
.tick{display:flex;gap:14px;align-items:flex-start;min-height:44px;margin:0 0 14px;max-width:60ch}.tick input{flex:none;width:28px;height:28px;margin:0;accent-color:var(--pink)}
.line{display:flex;flex-wrap:wrap;gap:0 14px;align-items:flex-end}.line .field{flex:1 1 260px}.line button{margin-bottom:18px}.row{display:flex;flex-wrap:wrap;gap:12px}
.problem{color:#a3123f;font-weight:700}.danger{color:#a3123f;border-color:#a3123f}
.kids,.visits{list-style:none;padding:0;margin:0 0 18px}.kids a{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0 16px;min-height:64px;padding:10px 4px;border-bottom:2px solid #c9dfe8;text-decoration:none}.kids b{font:700 23px ${HAND};text-decoration:underline;text-decoration-thickness:2px}
.visits li{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px 16px;padding:12px 0;border-bottom:2px solid #c9dfe8}.visits span{flex:1 1 300px}
.card{display:flex;flex-wrap:wrap;gap:24px;align-items:center}.card>div{flex:1 1 280px}svg.qr{width:240px;height:auto}.code{font:700 25px ui-monospace,Menlo,monospace}
.link{background:#fff6cf;border:3px dashed var(--ink);border-radius:12px;padding:18px;font:600 17px/1.5 ui-monospace,Menlo,monospace;overflow-wrap:anywhere;user-select:all;-webkit-user-select:all}.foot{margin-top:3em}
`;

const doc = (title: string, style: string, body: string, index = false, script = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${index ? '<meta name="description" content="A game children play and build at the same time: a house on wheels that grows with every idea, with an AI helper called Doodle.">' : '<meta name="robots" content="noindex">'}<title>${esc(title)}</title><link rel="icon" href="/icon.svg"><style>${style}</style>${script && `<script src="${script}"></script>`}</head><body>${body}</body></html>`;

/** The frame around every parents' page. */
export const sitePage = (title: string, body: string) => doc(`${title} | Dream House Car`, ACCOUNT, `<header><div><a href="/welcome">Dream House Car</a><img src="/site/car.webp" alt="" width="858" height="414"></div></header><div class="grass"></div><main>${body}</main>`);

const FRONT = `${BASE}
.sky{position:relative;background:var(--sky);overflow:hidden}.in{max-width:1120px;margin:0 auto;padding:0 24px}
nav{position:relative;z-index:3;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 24px 0;font:700 24px/1.2 ${HAND}}nav a{display:inline-flex;align-items:center;min-height:52px;padding:0 6px;font-size:19px}
.sun,.cloud{position:absolute;height:auto}.sun{width:120px;right:5%;top:84px}.cloud{width:200px;right:10%;top:47%}.cloud.two{width:150px;right:-60px;top:27%}.cloud.three{width:170px;left:40%;top:52%}
.beat{position:relative;z-index:2;max-width:900px;margin:0 auto;padding:22px 24px}.beat h1{font-size:clamp(38px,5.4vw,72px);line-height:1.04;letter-spacing:-.02em;margin-bottom:.35em;max-width:17ch}.beat h2{font-size:clamp(32px,4.4vw,56px);line-height:1.08;margin-bottom:.3em}.beat p{font-size:clamp(18px,1.75vw,22px);max-width:44ch;margin:0}
.go{display:flex;flex-wrap:wrap;gap:16px;margin-top:22px}.go span{position:relative;display:inline-block}.go .button{min-height:80px;padding-inline:28px;font-size:21px}.go img,.stone,.bubble{display:none}
.rig{position:relative;z-index:1;width:min(94vw,858px);margin:20px auto -6px}
.ride .way{height:520vh}.ride .stage{position:sticky;top:0;height:100vh;height:100svh}.ride .way .grass{position:absolute;inset:auto 0 0}
.ride .beat{position:absolute;margin:0;padding:0;opacity:0;transform:translateY(14px);transition:opacity .35s,transform .35s;pointer-events:none}.ride .beat.on{opacity:1;transform:none}
.ride .rig{position:absolute;left:0;bottom:70px;margin:0;will-change:transform;touch-action:pan-y}.ride .rig img{visibility:hidden}.ride .rig.whole img{visibility:visible}
.body,.wheel,.paper,.bubble{position:absolute}.body{inset:0;background:url(/site/car-body.webp) 0 0/100% 100%;transform-origin:50% 88%}.wheel{background-image:url(/site/car-wheels.webp)}
.paper{background:#fffaf0;border:2px dashed #a48ae8;border-radius:6px;transform-origin:50% 0;transition:transform .45s cubic-bezier(.5,-.4,.7,1),opacity .2s .3s}.paper.gone{transform:perspective(300px) rotateX(-100deg);opacity:0}
.ride .bubble{display:block;bottom:calc(100% + 10px);width:max-content;max-width:min(340px,84vw);padding:10px 18px;background:#fff;border:3px solid var(--ink);border-radius:22px 26px 20px 24px;font:700 19px/1.25 ${HAND};opacity:0;transform:scale(.6);transform-origin:50% 100%;transition:opacity .15s,transform .3s cubic-bezier(.3,1.7,.6,1)}.ride .bubble.on{opacity:1;transform:none}
.ride .stone{display:block;position:absolute;bottom:72px;z-index:1;height:auto}
.ride .b1{top:17%;left:38%;width:54%}.ride .b2{top:20%;left:55%;width:40%}.ride .b3{top:12%;left:7%;width:78%}.b3 p{max-width:60ch}.ride .end{top:18%;left:5%;width:40%}
.ride .end{visibility:hidden}.ride .here .end{visibility:visible;opacity:1;transform:none;pointer-events:auto}
.ride .end .go{display:grid;gap:30px;justify-items:start;margin-top:clamp(28px,9vh,96px)}
.ride .go .flown img{display:block;position:absolute;width:128px;max-width:none;left:30px;bottom:62px;z-index:2;pointer-events:none;transform:translate(-70vw,-24vh)}
.ride .here .flown img{animation:fly 2.4s both}.ride .here .flown a{animation:drop 2.4s both}
.ride .go .cloudy img{display:block;position:absolute;width:270px;max-width:none;left:-18px;top:-22px;pointer-events:none}.ride .cloudy a{opacity:0;transform:scale(.8)}
.ride .here .cloudy img{transition:transform 1.3s 1.7s cubic-bezier(.5,0,.3,1);transform:translateX(88%)}.ride .here .cloudy a{opacity:1;transform:none;transition:opacity .2s 1.9s,transform .45s 1.9s cubic-bezier(.3,1.7,.6,1)}
@keyframes fly{0%{transform:translate(-70vw,-24vh) rotate(6deg)}22%{transform:translate(-30vw,-9vh) rotate(-4deg)}42%,46%{transform:translate(0,-86px) rotate(0)}100%{transform:translate(115vw,-62vh) rotate(-14deg)}}
@keyframes drop{0%{transform:translate(-70vw,-24vh) rotate(6deg)}22%{transform:translate(-30vw,-9vh) rotate(-4deg)}42%,46%{transform:translate(0,-86px) rotate(0);animation-timing-function:cubic-bezier(.5,0,.9,.6)}59%{transform:none;animation-timing-function:ease-out}66%{transform:translateY(-24px) rotate(-3deg);animation-timing-function:ease-in}73%{transform:none;animation-timing-function:ease-out}77%{transform:translateY(-7px)}81%,100%{transform:none}}
@media(max-width:899px),(max-aspect-ratio:1/1){.ride .beat{left:24px;right:24px;width:auto;top:clamp(84px,13%,190px)}.ride .end .go{gap:18px;margin-top:20px;margin-top:clamp(20px,calc(24svh - 135px),120px)}.ride .cloud.two,.ride .cloud.three{display:none}.ride .sun{width:90px;top:40%;right:14px;opacity:1}.ride .cloud{top:47%;right:48%;opacity:1}}
.grass{height:84px;background:url(/site/ground.webp) 0 0/210px 84px repeat-x}
.under{position:relative;color:#fff;background:linear-gradient(#5b4032e0,#4a3329e8),url(/site/rock-cave.webp) 0 0/200px}.under .in{padding-block:clamp(40px,7vw,88px)}
.under h2,.cave h2{font-size:clamp(31px,4.6vw,50px);margin-bottom:.5em;max-width:18ch}
.does{display:grid;gap:clamp(36px,6vw,72px);margin-top:44px}.do{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:clamp(20px,5vw,64px);align-items:center}.do:nth-child(even){grid-template-columns:minmax(0,1.25fr) minmax(0,1fr)}.do:nth-child(even) img{order:2}
.do img{width:min(300px,100%);height:auto;margin:auto;filter:drop-shadow(0 6px 0 #0003)}.do .small{width:130px}.do h3{font-size:clamp(24px,2.8vw,32px);margin-bottom:.35em}.do p{margin:0}
.cave{color:#fff;background:linear-gradient(#4a3329,var(--deep) 180px)}.cave .in{padding-block:clamp(56px,8vw,104px) 0}
.cave ol{padding:0;margin:34px 0 38px;list-style:none;counter-reset:s;display:grid;gap:22px;max-width:660px}.cave li{counter-increment:s;display:grid;grid-template-columns:56px 1fr;gap:18px}.cave li:before{content:counter(s);display:grid;place-items:center;width:52px;height:52px;border-radius:50% 46% 52% 48%;background:var(--sun);color:var(--ink);font:700 26px ${HAND}}.cave li p{margin:0;align-self:center}
.keep{margin-top:clamp(52px,8vw,96px)}.gems{display:flex;justify-content:space-between;align-items:flex-end;margin-top:36px}.gems img{width:clamp(74px,12vw,130px);height:auto}.gems img:nth-child(2){width:clamp(50px,8vw,84px)}
@media(max-width:640px){.cloud,.sun{opacity:.5}.sun{width:84px;top:74px;right:-20px}.do,.do:nth-child(even){grid-template-columns:1fr}.do:nth-child(even) img{order:0}.do img{margin:0;width:190px}.do .small{width:96px}}
`;
const pic = (name: string, w: number, h: number, alt = '', cls = '') => `<img src="/site/${name}.webp" width="${w}" height="${h}" alt="${alt}"${cls ? ` class="${cls}"` : ''}>`;

/** `kitUrl` (KIT_URL): where other families can get the starter kit; left out, there is no link. */
export const frontPage = (kitUrl = '') => doc('Dream House Car', FRONT, `<section class="way"><div class="stage sky">${pic('sun', 160, 160, '', 'sun')}${pic('sky-cloud-0', 230, 100, '', 'cloud')}${pic('sky-cloud-1', 230, 100, '', 'cloud two')}${pic('sky-cloud-0', 230, 100, '', 'cloud three')}
<nav><span>Dream House Car</span><a class="skip" href="#sign-in">Sign in</a></nav>
<div class="beat b1 on" data-from="0" data-to=".2"><h1>A house on wheels, designed by kids</h1><p>Dream House Car is a game for the browser and the iPad. Children play it, and they build it too: they dream up rooms with Doodle, an AI helper, and the house gets bigger.</p></div>
<div class="beat b2" data-from=".2" data-to=".39"><h2>Play it</h2><p>Run, climb and leap through jungles, caves and a desert. Win over a dragon. Then find the car, step inside, and walk around the house in 3D.</p></div>
<div class="beat b3" data-from=".39" data-to=".82"><h2>Then build more of it</h2><p>Children draw a room, or just say what they wish for. Doodle, an AI helper, turns the idea into something they can walk into. The house grows, and the top floor is still waiting for ideas.</p></div>
<div class="beat end" id="sign-in"><h2>Hop in</h2><p>Players have a card to scan. Parents have an account.</p>
<div class="go"><span class="flown">${pic('critter-eagle', 170, 130)}<a class="button main" href="/scan">Scan my card and play</a></span><span class="cloudy"><a class="button" href="/parents">Parent sign-in</a>${pic('sky-cloud-0', 230, 100)}</span></div></div>
<div class="rig">${pic('car', 858, 414, 'A long pink house on wheels, cut open to show its rooms, with a rainbow slide down one side and a pool at the bottom')}</div>
${pic('stone', 120, 69, '', 'stone').repeat(5)}<div class="grass"></div></div></section>
<main><section class="under"><div class="in"><h2>More of what they do</h2><div class="does">
<div class="do">${pic('player0', 60, 110, '', 'small')}<div><h3>Design the house</h3><p>There is a drawing desk in the Blueprint Room. They move rooms around, make them giant or teeny tiny, and lay out every bed and slide. Doodle, the AI helper, sketches what they describe, and they keep it or try again.</p></div></div>
<div class="do">${pic('ride-hopper', 172, 140)}<div><h3>Find the hidden cars</h3><p>Running and jumping levels go from the meadow to the caves. In the desert, cars hide behind the rocks with only a bit showing. They go faster and jump further.</p></div></div>
<div class="do">${pic('dragon-green-happy', 340, 250)}<div><h3>Calm a dragon</h3><p>Dragons guard the way on. It is a real challenge, with as many tries as it takes.</p></div></div>
<div class="do">${pic('cover-bush', 190, 124)}<div><h3>Build with friends</h3><p>Children see each other in the game and build in the same house. There is no chat between them, and nobody comes in without an invitation.</p></div></div>
</div></div></section>
<section class="cave"><div class="in"><h2>For parents</h2><p>The game is only open to friends for now. A family joins with a link from the person who runs it.</p>
<ol><li><p>Open your invitation link and make an account. Your family gets a house of its own.</p></li><li><p>Add your children. A nickname is enough.</p></li><li><p>Print their cards. They scan the card on an iPad or computer, and they are in.</p></li><li><p>Invite another family to your house if you like. You can stop the visits at any time.</p></li></ol>
<p><a class="button main" href="/parents">Sign in to your family’s page</a></p>
<div class="keep"><h2>What the game keeps</h2><p>Your email address, your children’s nicknames, and what they make. There are no adverts, and nothing is sold. <a href="/privacy">Read exactly what is kept, and where it goes</a>.</p></div>
${/^https:\/\/[^\s"<>]+$/.test(kitUrl) ? `<div class="keep"><h2>Make your own</h2><p>If somebody at your house likes to tinker with computers, you can build a game like this with your own children. <a href="${esc(kitUrl)}">Get the free starter kit on GitHub</a>.</p></div>\n` : ''}<div class="gems">${pic('crystal-0', 130, 150)}${pic('crystal-1', 130, 150)}${pic('crystal-0', 130, 150)}</div></div></section></main>`, true, '/site/ride.js?v=2');

/** Plain and true: change this when the game starts keeping or sending anything else. `ai` is who gets the chats now (ai.ts). */
export const privacyPage = (ai: string | undefined) => sitePage('What the game keeps', `<h1>What the game keeps</h1>
<h2>About you</h2><p>Your name, your email address, and when you last signed in. Your password is kept only in a scrambled form that nobody can read back. The email address is for signing in.</p>
<h2>About your children</h2><p>The first name or nickname you give them, when they last played, and what they make: rooms, drawings, settings, and their chats with Doodle. Please use a nickname if you prefer.</p>
<h2>Who can see it</h2><p>The grown-ups of your house, the families you invite, and the person who runs the game. The person who runs it can read what children ask for, to fix problems and answer their wishes. Children who play together see each other’s nickname and character. They cannot send each other messages.</p>
<h2>What leaves this server</h2><p>${ai ? `Doodle is an AI. What a child writes or says to Doodle, and any drawing they show it, is sent to ${esc(ai)}, to get an answer. The nickname your child uses goes with it.` : 'The AI helper is switched off now, so chats are not sent anywhere.'} If a child uses the microphone button, their browser turns the speech into words, and the browser’s maker (such as Apple or Google) may do that on its own computers. The website itself reaches you through Cloudflare. There are no adverts or tracking.</p>
<h2>Deleting it</h2><p>You can remove a child’s card or delete your account on your family’s page. When the last grown-up of a house leaves, the house and everything in it goes too. What a child made or said in a friend’s house stays in that house; ask that family or the person who runs the game to remove it. Copies stay in the server’s backups until those are replaced.</p>
<h2>Cookies</h2><p>Only the ones that keep you or your child signed in, and one that remembers which house a child picked.</p>`);

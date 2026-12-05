// On a short phone a step is a list of decisions. Its card carries the full facts and
// the station's actual action, including disabled states, costs and contract progress.
import { t, itemName } from '../i18n/index.js';
import { detail } from './hub.js';
import { LIFT_SUBS, LIFT_TABS, liftGaps, STEP_STATE } from './elevator.js';
import { inspectSheet, isShortTouch } from './short-sheet.js';
import { districtSvg, mapLegend } from './district-map.js';
import { chapterMode } from '../sim/chapter-track.js';
import { departureProfile, hubTutorialActive } from '../sim/profile.js';
import { wardBrief } from './chapter-card.js';
import { liftLabel, loadoutSummary, itineraryLabel, trainingCounterNotice } from './loadout.js';
import { CLASSES, tierNumeral } from '../sim/data.js';
import { contractTitle, ensureOps } from '../sim/contracts.js';
import { pieceFacts } from './bag.js';

const views = new WeakMap();
const text = el => el?.textContent.trim() || '';
const at = (el, sel) => text(el.querySelector(sel));
const row = (label, value, html) => ({ label, value, html });

// Project the rendered station controls, rather than maintaining a second set of prices,
// route locks or acceptance handlers. Only the chosen step exists in either presentation.
function stepGroups(game, source) {
  const {profile:p, liftTab:tab, liftSub:sub} = game;
  const groups = [], nodes = sel => [...source.querySelectorAll(sel)];
  const add = (id, title, rows) => { if (rows.length) groups.push({id, title:t(title), rows}); };
  const pick = (selector, label, value, extra = () => '') => nodes(selector).map(el => row(at(el,label) || text(el),
    (el.getAttribute('aria-pressed') === 'true' ? '✓ ' : '') + at(el,value), () => el.outerHTML + extra(el)));
  if (tab === 'route' || tab === 'summary') {
    add('mode', 'MODE', pick('[data-act=mode]', 'b', 'small', () => source.querySelector('.modeLines')?.outerHTML || ''));
  }
  if (tab === 'route') {
    const tiers = pick('[data-act=tier]', 'b', 'small', () => source.querySelector('.tierCards + .empty')?.outerHTML || '');
    add('tier', 'THREAT TIER', tiers.length ? tiers : [row(t('TIER {tier}',{tier:'I'}), '✓', t('Spindle Ward'))]);
    add('class', 'CLASS', pick('.clsPick','b','small'));
    for (const [leg,title] of [['first','FIRST DISTRICT'],['far','FAR BANK']]) {
      add(leg, title, nodes(`[data-act=leg][data-id=${leg}]`).map(el => {
        const name = at(el, ':scope > span'), id = el.dataset.i || null;
        return row(name, (el.getAttribute('aria-pressed') === 'true' ? '✓ ' : '') + at(el, 'small'), () => {
          const choose = el.cloneNode(true);
          choose.querySelector('svg').remove();
          return `<div class="liftDistrict">${districtSvg(id, leg)}${mapLegend(id, leg)}</div>` +
            `${source.querySelector('.routeScene + .empty')?.outerHTML || ''}<div class="acts">${choose.outerHTML}</div>`;
        });
      }));
    }
  } else if (tab === 'loadout') {
    const stock = p.stash.filter(LIFT_SUBS[sub].lists);
    const piece = (it, value = '') => row(itemName(it), value, () => detail({...game,hubSel:it.uid}, 'elevator'));
    // A receipt (or opening an item) cannot drop entries beyond the desktop shelf page.
    add('warehouse','WAREHOUSE', stock.length ? stock.map(it => piece(it, pieceFacts(it).value)) : [row(t('WAREHOUSE'), '0', source.querySelector('.shelfGrid .empty')?.outerHTML || '')]);
    if (sub === 'gear') {
      add('fitted','KIT CONDITION', nodes('.kitRow').map(el => {
        const uid=el.querySelector('[data-uid]')?.dataset.uid, it=Object.values(p.equipped).find(i=>i?.uid===uid);
        return it ? piece(it,at(el,'.kitFacts small')) : row(at(el,'.kitFacts b'),'—',el.outerHTML);
      }));
    } else {
      add('fitted',sub==='pack'?'BAG BAR':'Insurance drone', nodes('.carrySlot').map(el => {
        const uid=el.querySelector('[data-uid]')?.dataset.uid, it=[...p.bags,p.bay].find(i=>i && i.uid===uid);
        return it ? piece(it,at(el,'.slotName')) : row(at(el,'.slotName'),'—', (sub==='pack' ? source.querySelector('.bagBar ~ .empty') : source.querySelector('.bagBar + .empty'))?.outerHTML || el.outerHTML);
      }));
      if (sub === 'pack') {
        add('bag','RAID BACKPACK', [row(at(source,'.bagLoad'), at(source,'.pockets > span'), source.querySelector('.bagPreview').outerHTML)]);
        const orders = nodes('.medOrder').map(el => row(at(el,'b'),at(el,'small'),el.outerHTML));
        add('meds','Medical stock',orders.length ? orders : [row(t('Medical stock'),'0',t('No paid doses in stock. The Quartermaster sells them at the COUNTER.'))]);
      }
      const shop = nodes('.liftShop .ware').map(el => row(at(el,'b'), at(el,'button') || at(el,'small'),
        () => `${trainingCounterNotice(p)}${el.outerHTML}<p>${t('Every purchase goes to the warehouse as an item, the same as at the COUNTER.')}</p>`));
      add('shop','QUICK BUY',shop);
    }
  } else if (tab === 'missions') {
    const board = nodes('.opRow').map(el => row(at(el,'.ot b'),at(el,'.op button') || at(el,'.op small'),el.outerHTML));
    const cols = nodes('.stCol');
    add('contracts',chapterMode(p)==='mainline'?'Spindle Ward':'OPERATIONS',board.length ? board :
      [row(at(cols[0],'.box h3') || at(cols[0],'h3'),'',cols[0].querySelector('.box').innerHTML)]);
    add('sectors','SECTOR INTEL',nodes('.sector, .stCol.narrow .statline').map(el => row(at(el,'b,span:first-child'),at(el,'.lv,span:last-child'),el.outerHTML)));
  } else if (tab === 'summary') {
    add('manifest','DEPLOYMENT',pick('[data-tile]','.manHead','.manVal'));
    groups.reverse();
  }
  return groups;
}

function checklist(game, source, panel) {
  const p = game.profile, tab = game.liftTab;
  const preview = hubTutorialActive(p) ? departureProfile(p) : p;
  const gaps = liftGaps(preview).filter(g => tab === 'summary' || g.tab === tab);
  const state = STEP_STATE[gaps.length ? 'gap' : 'ok'];
  const title = `${t(LIFT_TABS[tab].title)} · ${t('BRIEFING')}`;
  const guidance = [panel.querySelector(':scope > .check.next'), panel.querySelector(':scope > .note'), source.querySelector(':scope > small')];
  const story = chapterMode(preview) === 'mainline', kit = loadoutSummary(preview);
  const route = `${t(story ? 'MAINLINE' : 'FREE EXPLORATION')} · ${t('Tier {tier}', {tier:tierNumeral(story ? 1 : preview.tier)})} · ${t(CLASSES[preview.classId].name)}`;
  const lines = tab === 'route' ? [route, story ? wardBrief(preview) : itineraryLabel(preview)]
    : tab === 'loadout' ? [kit.pack, kit.meds, `${t('Insurance drone')} · ${kit.drone}`]
    : tab === 'missions' ? story ? [wardBrief(preview)] : ensureOps(preview).active.map(c => `${t(contractTitle(c))} · ${c.have}/${c.need}`)
    : [route, liftLabel(p)];
  if (!lines.length) lines.push(t('No contract held.'));
  const body = `${lines.map(line => `<p>${line}</p>`).join('')}${guidance.filter(Boolean).map(el=>el.outerHTML).join('')}` +
    (gaps.length ? gaps.map(g => `<button type="button" class="gapMark" data-act="liftTab" data-gap="${g.id}" data-id="${g.tab}" data-i="${g.sub}">${t(g.slot ? 'Worn equipment' : 'No belt equipped')}</button>`).join('') : `<p>✓ ${t(state.say)}</p>`);
  return {title,body,label:`${state.glyph} ${t('BRIEFING')}`};
}

export function installShortLift(panel, game, fresh, changeSub) {
  if (!panel || !isShortTouch()) return;
  const doc = panel.ownerDocument, cols = panel.querySelector('.stCols');
  // Keep the full renderer's controls and associated guidance together as detached
  // source material. A lazy card can still read the correct mode or district terms.
  const source = doc.createElement('div');
  source.append(...cols.children);
  const groups = stepGroups(game, source), check = checklist(game, source, panel);
  const step = `${game.liftTab}:${game.liftTab === 'loadout' ? game.liftSub : ''}`;
  let view = views.get(game);
  if (fresh || view?.step !== step) views.set(game, view = {step, group: 0, page: 0});
  const shell=doc.createElement('section'); shell.className='liftPage'; shell.setAttribute('aria-label',t(LIFT_TABS[game.liftTab].title));
  shell.innerHTML=`<div class="liftPickers"></div><div class="liftDecisions"><div class="liftEntries"></div><div class="liftPages"></div></div>`;
  const pickers=shell.querySelector('.liftPickers'), entries=shell.querySelector('.liftEntries'), pages=shell.querySelector('.liftPages');
  const selector=(id,title,choices,active,onChange)=>{
    const el=doc.createElement('select'); el.setAttribute(id,''); el.setAttribute('aria-label',title);
    for (const [key,name] of choices) el.add(new Option(name,key,false,key===active));
    el.onchange=()=>onChange(el.value); pickers.append(el); return el;
  };
  if (game.liftTab==='loadout') selector('data-lift-sub',t('LOADOUT'),Object.entries(LIFT_SUBS).map(([id,S])=>[id,t(S.title)]),game.liftSub,changeSub);
  view.group=Math.min(view.group,groups.length-1);
  selector('data-lift-group',t(LIFT_TABS[game.liftTab].title),groups.map(g=>[g.id,g.title]),groups[view.group].id,id=>{
    view.group=groups.findIndex(g=>g.id===id); view.page=0; draw();
  });
  const checkBtn=doc.createElement('button'); checkBtn.type='button'; checkBtn.dataset.liftCheck=''; checkBtn.textContent=check.label;
  checkBtn.setAttribute('aria-label',check.title); checkBtn.setAttribute('aria-haspopup','dialog'); checkBtn.onclick=()=>inspectSheet(panel,checkBtn,check.title,check.body); pickers.append(checkBtn);
  function draw() {
    const {id,rows}=groups[view.group], count=Math.ceil(rows.length/4); entries.dataset.group=id;
    view.page=Math.min(view.page,count-1); entries.replaceChildren(); pages.replaceChildren();
    for (const [i,r] of rows.slice(view.page*4,view.page*4+4).entries()) {
      const el=doc.createElement('button'); el.type='button'; el.dataset.liftEntry=String(view.page*4+i);
      const name=doc.createElement('b'), value=doc.createElement('small'); name.textContent=r.label; value.textContent=r.value;
      el.append(name,value); el.setAttribute('aria-haspopup','dialog');
      el.onclick=()=>{ view.entry=el.dataset.liftEntry; inspectSheet(panel,el,r.label,typeof r.html==='function'?r.html():r.html); }; entries.append(el);
    }
    if (count>1) {
      const turn=(delta,title)=>{ const el=doc.createElement('button'); el.type='button'; el.textContent=delta<0?'‹':'›'; el.setAttribute('aria-label',t(title));
        el.disabled=view.page+delta<0||view.page+delta>=count; el.onclick=()=>{view.page+=delta; draw(); entries.firstElementChild.focus({preventScroll:true});}; return el; };
      pages.append(turn(-1,'Previous page'),doc.createTextNode(t('Page {page} of {pages}',{page:view.page+1,pages:count})),turn(1,'Next page'));
    }
  }
  draw();
  const launch=source.querySelector('.liftLaunch'), steps=source.querySelector('.liftSteps');
  cols.replaceChildren(launch,steps,shell); panel.classList.add('shortLift');
  // The training prompt, transaction notice and restore terms remain in the checklist.
  // Surface any receipt immediately without growing the sheet or hiding deployment.
  const notice=panel.querySelector(':scope > .note, :scope > .check.next');
  if (notice) { checkBtn.textContent=notice.textContent; checkBtn.setAttribute('aria-label',`${check.title} · ${notice.textContent}`); }
}

// An action replaces the entire station. Return to the item that opened its card,
// or the next available decision when that item left the warehouse.
export function refocusLiftEntry(panel, game) {
  const entry=views.get(game)?.entry;
  (panel.querySelector(`[data-lift-entry="${entry}"]`) || panel.querySelector('[data-lift-entry]'))?.focus({preventScroll:true});
}

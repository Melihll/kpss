import {createElement} from 'react';import {renderToStaticMarkup} from 'react-dom/server';import {MemoryRouter} from 'react-router-dom';import {beforeEach,describe,expect,it,vi} from 'vitest';
const state=vi.hoisted(()=>({value:{} as any}));vi.mock('../hooks/useWeeklyStudyView',()=>({useWeeklyStudyView:()=>state.value}));
vi.mock('../hooks/useTaskMaterialDrawer',()=>({useTaskMaterialDrawer:()=>({openTaskMaterial:vi.fn(),materialDrawer:null})}));
vi.mock('../hooks/useWeekStudyAction',()=>({useWeekStudyAction:()=>({session:null,next:null,ready:false,busy:false,error:null,start:vi.fn(),retry:vi.fn()})}));
import {WeekPage} from './WeekPage';
const render=()=>renderToStaticMarkup(createElement(MemoryRouter,null,createElement(WeekPage)));
beforeEach(()=>{state.value={data:null,loading:false,error:null,retry:vi.fn()};});
describe('Week recovery and protected material presentation',()=>{
 it('unavailable API offers retry and existing work without first-plan creation',()=>{state.value.error='WEEK_VIEW_UNAVAILABLE';const html=render();expect(html).toContain('Haftalık veriler yüklenemedi');expect(html).toContain('Mevcut çalışmalarını aç');expect(html).not.toContain('/first-plan');});
 it('expired authentication exposes login and does not fabricate zero metrics',()=>{state.value.error='UNAUTHORIZED';const html=render();expect(html).toContain('href="/login"');expect(html).toContain('Oturumun sona ermiş');expect(html).not.toContain('Planlandı');});
 const fixture=()=>{const metrics={declaredMinutes:60,effectiveMinutes:60,plannedMinutes:30,plannedCreditMinutes:0,actualMinutes:0,extraActualMinutes:0,calendarPlannedCreditMinutes:0,remainingPlannedMinutes:30,unallocatedMinutes:30,activeSessionCount:0,completedTaskCount:0};return {weekStart:'2026-10-12',weekEnd:'2026-10-18',today:'2026-10-11',currentWeek:'2026-10-05',nextWeek:'2026-10-12',mode:'daily_minutes',knownHistoricalWeeks:[],plans:[{id:'protected-plan'}],totals:{...metrics,taskCount:1,weeklyCeilingMinutes:null,planFulfillmentPercent:0},days:[{...metrics,date:'2026-10-12',status:'SUPPORTED',warnings:[],exceptions:[],overrides:[],tasks:[{id:'real-task',title:'Protected actual material',subjects:{name:'Matematik'},resource_id:'source',resources:{id:'source',name:'Owned source',resource_type:'book'},status:'ready',work_mode:'book',estimated_minutes:30,plannedCreditMinutes:0,remainingPlannedMinutes:30,protected:true,eligibleToday:false}]}],firstPlan:{eligible:true,reasons:[],subjectsWithoutSources:[]},hasAnyPlan:true,hasProtectedWork:true,periods:[],dataWarnings:[],capacityStatus:'SUPPORTED'};};
 it('opens next Monday’s creation flow from a Sunday even for a profile without an initial manual receipt',()=>{
   const data=fixture(), day=data.days[0]!;
   state.value={...state.value,ownerId:'owner',data:{...data,weekStart:data.currentWeek,weekEnd:data.today,profileId:'profile',initialPlanStartDate:null,days:[{...day,date:data.today}]}};
   expect(render()).toMatch(/href="\/first-plan\?mode=weekly&amp;profileId=profile&amp;weekStart=2026-10-12&amp;intent=next-week"[^>]*>.*?Gelecek Haftayı Oluştur/);
 });
 it('offers creation on a blank future week but not on an already saved future week',()=>{
   const data=fixture();
   state.value={...state.value,ownerId:'owner',data:{...data,profileId:'profile'}};
   expect(render()).not.toContain('Gelecek Haftayı Oluştur');
   state.value.data={...state.value.data,plans:[]};
   expect(render()).toContain('Gelecek Haftayı Oluştur');
 });
 it('optional material failure retains protected task without claiming exact scope is absent',()=>{state.value.data={...fixture(),materialDetailsUnavailable:true};const html=render();expect(html).toContain('real-task');expect(html).toContain('Materyal ayrıntıları yüklenemedi');expect(html).not.toContain('Göreve özel kapsam belirtilmemiş');expect(html).not.toContain('href="/first-plan"');});
 it('future protected work never gets a study-start link or automatic date change',()=>{state.value.data=fixture();const html=render();expect(html).toContain('12 Ekim Pazartesi');expect(html).not.toContain('/?task=');expect(html).toContain('30 dk kaldı');});
 it('keeps unknown plan fulfillment and task actual minutes unknown without drawing a progress bar',()=>{const data=fixture();state.value.data={...data,totals:{...data.totals,actualMinutes:null,planFulfillmentPercent:null}};const html=render();expect(html).toContain('Gerçek çalışma</dt><dd>N/A</dd>');expect(html).not.toContain('<progress');});
 it('keeps Week mutations and the Planner recommendation out of an ordinary current-week read',()=>{const data=fixture();state.value.data={...data,revision:'real',today:data.weekStart,currentWeek:data.weekStart};const html=render();expect(html).not.toMatch(/Görev Ekle|Planı düzenle|Görevi taşı|Haftalık plan önerisi/);});
 it('guides the user to the existing Today link for an eligible unfinished task',()=>{
   const data=fixture(),day=data.days[0]!,task=day.tasks[0]!;
   state.value.data={...data,revision:'real',today:day.date,currentWeek:data.weekStart,days:[{...day,tasks:[{...task,status:'partially_completed',eligibleToday:true}]}]};
   const html=render();
   expect(html).toContain('Çalışmaya dönmek için görev ayrıntısını aç.');
   expect(html).toMatch(/href="\/\?task=real-task"[^>]*>Çalışmaya dön<\/a>/);
   expect(html).not.toContain('Başlatılabilecek uygun çalışma yok.');
 });
 it('shows the empty return message when today has no eligible task',()=>{
   const data=fixture(),day=data.days[0]!,task=day.tasks[0]!;
   state.value.data={...data,revision:'real',today:day.date,currentWeek:data.weekStart,days:[{...day,tasks:[{...task,status:'completed'}]}]};
   const html=render();
   expect(html).toContain('Bugün için dönülebilecek görev yok.');
   expect(html).not.toContain('href="/?task=real-task"');
 });
 it('presents the date range as the title and groups numbered resource rows as one disclosure list',()=>{
   const data=fixture();const day=data.days[0]!;
   state.value.data={...data,days:[{...day,tasks:[...day.tasks,{...day.tasks[0]!,id:'second-task'}]}]};
   const html=render();
   expect(html).toContain('<h1>12 — 18 Ekim</h1>');
   expect(html.match(/name="wv-week-tasks"/g)).toHaveLength(2);
   expect(html).toContain('aria-hidden="true">01</span>');
   expect(html).toContain('aria-hidden="true">02</span>');
   expect(html).toContain('<strong>Owned source</strong>');
 });
 it('renders the API material range inside a closed task disclosure, without deriving pages from its title',()=>{
   const data=fixture(),day=data.days[0]!,task=day.tasks[0]!;
   state.value.data={...data,days:[{...day,tasks:[{...task,title:'Misleading title 900–999 sayfa',material_resource_id:'source',material_scope:{kind:'page_range',resourceId:'source',resourceUnitId:'unit',pageStart:10,pageEnd:20,completedThroughPage:12,completed:false}}]}]};
   const html=render();
   expect(html).toMatch(/<details name="wv-week-tasks" class="wv-task[^>]*>/);
   expect(html).not.toMatch(/<details name="wv-week-tasks"[^>]*\bopen/);
   expect(html).toContain('10–20');
   expect(html).not.toContain('Materyali aç');
   state.value.data={...state.value.data,revision:'visual'};
   expect(render()).toContain('Materyali aç');
   state.value.data={...data,days:[{...day,tasks:[{...task,title:'Misleading title 900–999 sayfa'}]}]};
   expect(render()).toContain('Göreve özel kapsam belirtilmemiş');
 });
});

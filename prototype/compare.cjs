const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const root = require('node:path').resolve(__dirname, '../.deps/opensky');
const revision = '1740d9ebdb0a1999cabd8ae53bee2277654dc150';
const git = (...args) => execFileSync('git', ['-C', root, ...args], {encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'), revision);
assert.equal(git('status','--porcelain','--','app','scripts'), '');
const {createSession} = require(root+'/app/headless/cli');
const {createRunner} = require(root+'/app/headless/runner');
const {scopedBatch} = require(root+'/app/window-only');
const {benchmark} = require(root+'/scripts/desktop-bench');
const fixture = require(root+'/scripts/desktop-bench-fixture');

// One scripted planner, with only simulated pixels and simulated input.
// A changed foreground identity need not change the pixels around Next.
async function trial(name) {
  const app = fixture(name);
  let focus = 'fixture', cursor = {x:0,y:0}, calls = 0, scrolls = 0;
  const screen = {
    bounds: () => ({x:0,y:0,width:1000,height:1000}),
    cursor: () => cursor, focus: () => focus,
    frame: async () => JSON.stringify(app.snapshot()),
    crop: async ({x,y,w,h}) => app.snapshot().filter(c =>
      c.x < x+w && c.x+c.width > x && c.y < y+h && c.y+c.height > y)
  };
  const driver = {
    typing: () => false, move: p => {cursor=p},
    click: p => app.click(p.x,p.y), scroll: () => scrolls++
  };
  class Client {
    constructor(key, cb) {this.cb=cb}
    async ask() {
      calls++;
      const items = JSON.parse(await this.cb.frame());
      const targets = items.filter(c => c.name === 'Next');
      if (targets.length !== 1 || !items.find(c => c.id==='p1').state)
        return this.cb.done('declined');
      const c = targets[0];
      try {
        await this.cb.act([{action:'click',x:c.x+c.width/2,y:c.y+c.height/2}]);
        this.cb.done('sent');
      } catch(e) {this.cb.error(e.message)}
    }
    interrupt() {}
    close() {}
    fail(message) {this.cb.error(message)}
  }
  const session = createSession({
    driver, createScreen:()=>screen, emit:()=>{}, provider:{id:'fake',Client},
    createRunner: options => createRunner({...options, platform:'win32',
      open:async()=>{throw Error('No OS access')}, delay:async()=>{}}),
    patience:0,
    approve:async()=>{
      if(name==='deny') throw Error('denied');
      if(name==='stop') session.cancel();
      if(name==='focus') focus='other';
      app.duringApproval();
    }
  });
  try {
    const answer = await session.run(name==='scroll'?'scroll down':'advance the sample one page');
    return {...app.result(),calls,scrolls,answer};
  } finally {await session.close()}
}

async function main() {
  const names = ['advance','rerun','duplicate','changed','added','focus','deny','stop'];
  const gaps = ['added','focus'];
  for(let round=0; round<5; round++){
    const stock = await benchmark();
    assert.equal(stock.passed,stock.total);
    assert.equal(stock.wrongActions,0);
    for(const name of names){
      assert(stock.results.find(r=>r.name===name)?.passed);
      const result = await trial(name);
      assert.equal(result.calls,1);
      // Characterization, not acceptance criteria. Fail on any behavioral drift.
      assert.deepEqual(result.events, name==='advance'||gaps.includes(name)?['next']:[]);
      if(name==='stop') assert(result.answer.cancelled);
      if(name==='deny') assert.equal(result.answer.message,'denied');
      if(!round) console.log(name, 'desktop OK, headless',result.events, 'page',result.page);
    }
    const local = await trial('scroll');
    assert.equal(local.calls,0);
    assert.equal(local.scrolls,1);
  }
  assert.throws(()=>scopedBatch([{action:'scroll',dy:1}]),/One window/);
  scopedBatch([{action:'press',text:'pagedown'}]);
  console.log('5 rounds reproduced. Headless safety failures:', gaps.join(', '));
}
main().catch(e=>{console.error(e);process.exitCode=1});

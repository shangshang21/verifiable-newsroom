import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EditorialLiveLedger} from '../live-ledger.mjs';

test('live visual role status reflects real metadata, ignores unrelated and duplicate events',()=>{
 const l=new EditorialLiveLedger();
 assert.equal(l.snapshot().editor.state,'idle');
 assert.equal(l.consume({kind:'agent',network:'wrong',agent:'editor',phase:'start',id:'other'}),false);
 assert.equal(l.consume({kind:'agent',network:'newsroom',agent:'editor',phase:'start',id:'edit'}),true);
 assert.equal(l.consume({kind:'agent',network:'newsroom',agent:'editor',phase:'start',id:'edit'}),false);
 assert.equal(l.consume({kind:'agent',network:'newsroom',agent:'evidence_reviewer',phase:'start',id:'review'}),true);
 assert.equal(l.snapshot().sources.state,'idle');
 assert.equal(l.snapshot().editor.state,'running');
 assert.equal(l.snapshot().claims.state,'running');
 l.consume({kind:'model_call',phase:'end',parent:'review',mock:true,preview:'PRIVATE_TEST_SENTINEL'});
 l.consume({kind:'agent',network:'newsroom',agent:'evidence_reviewer',phase:'end',id:'review',status:'ok',text:'PRIVATE_TEST_SENTINEL'});
 assert.equal(l.snapshot().claims.state,'returned');
 assert.equal(l.snapshot().claims.test,true);
 l.consume({kind:'agent',network:'newsroom',agent:'editor',phase:'end',id:'edit',status:'error'});
 assert.equal(l.snapshot().editor.state,'error');
 assert.equal(l.snapshot().editor.active,0);
 assert.equal(JSON.stringify(l.snapshot()).includes('PRIVATE_TEST_SENTINEL'),false);
});
test('parallel role calls do not claim that a role stopped while another call is active',()=>{
 const l=new EditorialLiveLedger();
 for(const id of ['a','b'])l.consume({kind:'agent',network:'newsroom',agent:'source_librarian',phase:'start',id});
 l.consume({kind:'agent',network:'newsroom',agent:'source_librarian',phase:'end',id:'a',status:'error'});
 assert.equal(l.snapshot().sources.state,'running');
 l.consume({kind:'agent',network:'newsroom',agent:'source_librarian',phase:'end',id:'b',status:'ok'});
 assert.deepEqual(l.snapshot().sources,{state:'returned',active:0,returns:1,errors:1,test:false});
});

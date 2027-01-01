import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exactQuoteCandidate} from '../quote-assist.mjs';
test('literal source quote assistant preserves whitespace and exact UTF-16 strings',()=>{
 const text='A dated notice.\n原始引文。 No permanent change.';
 assert.equal(exactQuoteCandidate(text),text);
 assert.equal(exactQuoteCandidate(text,'原始引文。 '),'原始引文。 ');
 assert.equal(exactQuoteCandidate(text,'original quotation'),null);
 assert.equal(exactQuoteCandidate(text,'No Permanent change.'),null);
});
test('oversized source can only prefill an exact, bounded selection',()=>{
 const text='x'.repeat(2000)+' A precise quote.';
 assert.equal(exactQuoteCandidate(text),null);
 assert.equal(exactQuoteCandidate(text,'x'.repeat(1001)),null);
 assert.equal(exactQuoteCandidate(text,'A precise quote.'),'A precise quote.');
 assert.equal(exactQuoteCandidate(null),null);
});

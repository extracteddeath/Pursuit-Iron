// Haiden, Dec 26: "The plan view has all of the weeks laid out but doesn't
// show what each block is attached to those weeks". planBlocks groups a
// program's weeks into its blocks for both apps' week chips.
import test from 'node:test';
import assert from 'node:assert/strict';
import {planBlocks} from './plan-weeks.mjs';

test('weeks group into their blocks, in order, with the current one marked',()=>{
    const w=(id,blockId,phase)=>({id,blockId,phase});
    const weeks=[w('a','b0','hypertrophy_accumulation'),w('b','b0','hypertrophy_accumulation'),w('c','b0','hypertrophy_accumulation'),
        w('d','b1','strength_accumulation'),w('e','b1','strength_accumulation'),w('f','b2','recovery')];
    assert.deepEqual(planBlocks(weeks,'e'),[
        {n:1,title:'Hypertrophy',fromWeek:1,toWeek:3,current:false},
        {n:2,title:'Strength',fromWeek:4,toWeek:5,current:true},
        {n:3,title:'Deload',fromWeek:6,toWeek:6,current:false}]);
    assert.deepEqual(planBlocks([]),[]);
});

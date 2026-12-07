import {expect,it} from 'vitest';
import {refreshDelay} from './refreshSchedule';
it('keeps live game reads quick, slows the lobby and idle history',()=>{
 expect(refreshDelay({live:true,gamePage:true,failures:0})).toBe(8000);
 expect(refreshDelay({live:true,gamePage:false,failures:0})).toBe(15000);
 expect(refreshDelay({live:false,gamePage:false,failures:0})).toBe(60000);
});
it('backs off failures to at most five minutes',()=>{
 expect(refreshDelay({live:true,gamePage:true,failures:1})).toBe(16000);
 expect(refreshDelay({live:true,gamePage:true,failures:10})).toBe(300000);
});

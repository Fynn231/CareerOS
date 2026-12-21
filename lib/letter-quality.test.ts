import { expect, it } from 'vitest';
import { letterQuality } from './letter-quality';

const statements=[
  'Copper Kite drew me to this analyst role because you share open telescope logs with local schools.',
  'When our night crew missed an alert, I helped them restore the feed and wrote a checklist for the next shift.',
  'I’d love to help teachers see what their students recorded and explain gaps in the data before the next class.',
];
const fixture={employer:'Copper Kite',role:'Data analyst',posting:'Publish open telescope logs for schools.',
  resume:'I wrote a query to find missing readings.',known:{statements,tools:[],credentials:[]},
  text:'Dear Copper Kite team,\n\n'+statements.join('\n\n'),otherEmployers:['Paper Comet']};

it('separates posting detail, evidence and the seven advisory dimensions',()=>{
  const review=letterQuality(fixture);
  expect(review).toMatchObject({flags:[],claims:[],score:100,swap:'detail'});
  expect(review.rubric.map(r=>r.weight)).toEqual([20,20,15,15,15,10,5]);
  expect(letterQuality({...fixture,posting:''}).swap).toBe('unknown');
});

it.each(['Dear {{team}}', 'I saved 34 hours.', 'I wrote 7 scripts.', 'I worked for Paper Comet.','TBD'])(
  'withholds even a strong score on a claim flag: %s', line=>{
    const review=letterQuality({...fixture,text:fixture.text+'\n'+line});
    expect(review.score).toBeNull();
    expect(review.claims.length).toBeGreaterThan(0);
  });

it('flags a swappable letter, copied sentences, inflated tone, em dashes and length',()=>{
  const review=letterQuality({...fixture,text:'Dear Copper Kite team,\nI am the perfect fit — really!!\n'+fixture.resume});
  expect(review.swap).toBe('generic');
  expect(review.overlap).toHaveLength(1);
  expect(review.flags).toHaveLength(5);
  expect(review.score).toBeLessThan(50);
  expect(letterQuality({...fixture,text:'word '.repeat(501)}).flags).toContainEqual(expect.stringMatching(/length/));
});

import { expect, it } from 'vitest';
import { STAGES } from './stages';

it('ends the campaign with the former sixth puzzle and preserves its save ID', () => {
  expect(STAGES.map((stage) => stage.number)).toEqual([1, 2, 3, 4, 5]);
  expect(STAGES.map((stage) => stage.id)).not.toContain('stage-5');
  expect(STAGES[4]).toMatchObject({
    id: 'stage-6',
    title: 'STAGE 5: どうしてこうなった',
    titleEn: "STAGE 5: It's fine",
  });
});

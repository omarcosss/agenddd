import { fromGroups, groupProblem, toGroups, toWeek, type Group } from './week';

const office: Group = {
  days: [1, 2, 3, 4, 5],
  start: '09:00',
  end: '18:00',
  break: { start: '12:00', end: '13:00' },
};
const saturday: Group = { days: [6], start: '09:00', end: '13:00' };

describe('groups and weeks', () => {
  it('splits a day at the break and reads the same groups back', () => {
    const week = fromGroups([office, saturday]);
    expect(week[1]?.slice(0, 2)).toEqual([
      { start: '09:00', end: '12:00' },
      { start: '13:00', end: '18:00' },
    ]);
    expect(week[0]?.every(({ start, end }) => !start && !end)).toBe(true);
    expect(toGroups(week)).toEqual([office, saturday]);
  });

  it('has no group for a week without hours', () => {
    expect(toGroups(toWeek([]))).toEqual([]);
  });

  it.each([
    ['three periods', ['08:00-09:00', '10:00-11:00', '12:00-13:00']],
    ['a time off the half hour', ['09:10-18:00']],
    ['midnight', ['18:00-24:00']],
    ['a half filled period', ['09:00-']],
    ['periods that touch', ['09:00-12:00', '12:00-18:00']],
  ])('does not fit %s', (_name, periods) => {
    const windows = periods.map((period) => {
      const [start = '', end = ''] = period.split('-');
      return { weekday: 1, start, end };
    });
    expect(toGroups(toWeek(windows))).toBeNull();
  });
});

describe('groupProblem', () => {
  it('accepts complete groups and ignores an untouched one', () => {
    expect(groupProblem(office)).toBeNull();
    expect(groupProblem({ days: [], start: '', end: '' })).toBeNull();
  });

  it('names what is wrong', () => {
    expect(groupProblem({ ...saturday, days: [] })).toBe('noDays');
    expect(groupProblem({ ...saturday, end: '' })).toBe('missingTime');
    expect(groupProblem({ ...saturday, end: '08:00' })).toBe('endBeforeStart');
    expect(
      groupProblem({ ...saturday, break: { start: '12:00', end: '14:00' } }),
    ).toBe('breakOutside');
  });
});

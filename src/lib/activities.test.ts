import { describe, expect, it } from 'vitest';
import {
  ACTIVITIES,
  activityOf,
  EXERCISE_PICTURES,
  guessActivity,
  guessExercisePicture,
  guessSpaceIcon,
  knownActivity,
  knownExercisePicture,
  pictureOf,
  SPACE_ICONS,
  spaceIconOf,
} from './activities';
import { ActivityIcon, ExercisePicture, SpaceIcon } from '../icons';

describe('activity guesses', () => {
  it('reads the starter routines', () => {
    expect(guessActivity('Strength A — press')).toBe('strength');
    expect(guessActivity('Upper B')).toBe('strength');
    expect(guessActivity('Kettlebell menu')).toBe('kettlebell');
    expect(guessActivity('Clubs + mobility')).toBe('mobility');
    expect(guessActivity('Bike — Norwegian 4×4')).toBe('cycle');
    expect(guessActivity('Dog walk + loaded carries')).toBe('walk');
    expect(guessActivity('Easy walk / hike / cycle')).toBe('walk');
    expect(guessActivity('Easy run')).toBe('run');
    expect(guessActivity('Swim session')).toBe('swim');
    expect(guessActivity('Basic warm-up')).toBe('mobility');
  });

  it('falls back on the later names in turn', () => {
    expect(guessActivity(undefined, 'Intervals', '5K in 25 minutes', 'Outdoors')).toBe('run');
    expect(guessActivity('Evening routine', 'Mobility')).toBe('mobility');
    expect(guessActivity('Session 1', '6 weeks to 1,000 m', 'Swim')).toBe('swim');
    expect(guessActivity('Something new')).toBe('strength');
  });

  it('does not take kilograms for kilometres', () => {
    expect(guessActivity('Goblet squat 16 kg')).toBe('strength');
    expect(guessActivity('Tempo 5 k')).toBe('run');
  });

  it('resolves a programme day: rest, its own choice, the routine, then a guess', () => {
    expect(activityOf({ title: 'Rest', rest: true })).toBe('rest');
    expect(activityOf({ title: 'Easy run', activity: 'walk' }, { name: 'x', activity: 'swim' })).toBe('walk');
    expect(activityOf({ title: 'Easy run' }, { name: 'x', activity: 'swim' })).toBe('swim');
    expect(activityOf({ title: 'Long run' })).toBe('run');
    expect(activityOf({ title: 'Long run', activity: 'nonsense' })).toBe('run');
    expect(knownActivity('nonsense')).toBeUndefined();
  });
});

describe('space icon guesses', () => {
  it('reads the starter spaces', () => {
    expect(['Home', 'Gym', 'Outdoors', 'Swim', 'Mobility'].map(guessSpaceIcon)).toEqual(['home', 'gym', 'outdoors', 'pool', 'studio']);
    expect(guessSpaceIcon('Garage gym')).toBe('gym');
    expect(guessSpaceIcon('The shed')).toBe('garage');
    expect(guessSpaceIcon('Hotel')).toBe('travel');
    expect(guessSpaceIcon('Somewhere')).toBe('home');
  });

  it('prefers the icon chosen for a space', () => {
    expect(spaceIconOf({ name: 'Gym', icon: 'park' })).toBe('park');
    expect(spaceIconOf({ name: 'Gym' })).toBe('gym');
  });
});

describe('icon bank', () => {
  it('has a drawing for every activity and space icon', () => {
    for (const a of ACTIVITIES) expect(ActivityIcon[a.key]).toBeTruthy();
    for (const s of SPACE_ICONS) expect(SpaceIcon[s.key]).toBeTruthy();
  });
});

describe('exercise picture guesses', () => {
  const cases: [string, string][] = [
    ['Back squat', 'squat'],
    ['Goblet squat', 'squat'],
    ['Leg press', 'squat'],
    ['Bulgarian split squat', 'lunge'],
    ['Walking lunge', 'lunge'],
    ['Romanian deadlift', 'hinge'],
    ['Hip thrust', 'hinge'],
    ['Overhead press', 'press'],
    ['Bench press', 'press'],
    ['Turkish get-up', 'press'],
    ['Single-arm dumbbell row', 'row'],
    ['Face pull', 'row'],
    ['Pull-ups', 'pullup'],
    ['Lat pulldown', 'pullup'],
    ['Push-ups', 'pushup'],
    ['Dips', 'pushup'],
    ["Farmer's walk", 'carry'],
    ['Suitcase carry', 'carry'],
    ['Two-hand swing', 'swing'],
    ['Double clean', 'swing'],
    ['Hammer curl', 'curl'],
    ['Triceps pushdown', 'curl'],
    ['Side plank', 'plank'],
    ['Dead bug', 'plank'],
    ['Hamstring stretch', 'stretch'],
    ['Thoracic rotation', 'stretch'],
    ['Easy run', 'run'],
    ['Box jump', 'jump'],
    ['Jump squat', 'jump'],
    ['Burpees', 'jump'],
  ];

  it('reads the movement from the name', () => {
    for (const [name, picture] of cases) expect([name, guessExercisePicture(name)]).toEqual([name, picture]);
  });

  it('falls back on the section, then on the general picture', () => {
    expect(guessExercisePicture('Armour building complex', 'kettlebell')).toBe('swing');
    expect(guessExercisePicture('Cat-cow', 'mobility')).toBe('stretch');
    expect(guessExercisePicture('Assault bike', 'cardio')).toBe('run');
    expect(guessExercisePicture('Something new', 'machine')).toBe('general');
    expect(guessExercisePicture('Something new')).toBe('general');
  });

  it('prefers the picture chosen for an exercise, and ignores one it does not know', () => {
    expect(pictureOf({ name: 'Back squat', picture: 'jump' })).toBe('jump');
    expect(pictureOf({ name: 'Back squat', picture: 'nonsense' as never })).toBe('squat');
    expect(knownExercisePicture('nonsense')).toBeUndefined();
  });

  it('has a drawing for every exercise picture', () => {
    for (const e of EXERCISE_PICTURES) expect(ExercisePicture[e.key]).toBeTruthy();
  });
});

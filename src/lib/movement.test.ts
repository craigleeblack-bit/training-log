import { describe, expect, it } from 'vitest';
import type { Exercise } from '../db/schema';
import { guessMovement, movementOf, type Movement } from './movement';

const exercise = (over: Partial<Exercise>): Exercise => ({ id: 'e', name: 'x', measure: 'weight_reps', links: [], ...over });

describe('guessing the movement group from the name', () => {
  const names: Record<Movement, string[]> = {
    push: ['Bench press', 'Overhead press', 'Push-ups', 'Press-up', 'Dips', 'Triceps pushdown', 'Chest fly', 'Pec deck', 'Lateral raise'],
    pull: ['Pull-ups', 'Chin up', 'Bent-over row', 'Lat pulldown', 'Biceps curl', 'Face pull', 'Reverse fly', 'Band pull-apart'],
    legs: ['Goblet squat', 'Walking lunge', 'Romanian deadlift', 'Snatch-grip deadlift', 'Leg press', 'Leg curl', 'Calf raise', 'Hip thrust'],
    core: ['Side plank', 'Dead bug', 'Ab wheel', 'L-sit', 'Hanging leg raise', 'Pallof press', 'Sit-ups'],
    mobility: ['Calf stretch', 'Shoulder rotation', 'Adductor rocking', '90/90', 'Leg swings', 'Hip circles'],
    other: ['Kettlebell swing', 'Snatch', 'Clean and press', 'Turkish get-up', "Farmer's carry", 'Rowing machine', 'Easy run', 'Something made up'],
  };
  for (const [movement, list] of Object.entries(names))
    it(movement, () => expect(list.map((n) => [n, guessMovement(n)])).toEqual(list.map((n) => [n, movement])));
});

describe("an exercise's group", () => {
  it('is the one chosen for it, else the guess', () => {
    expect(movementOf(exercise({ name: 'Bench press' }))).toBe('push');
    expect(movementOf(exercise({ name: 'Bench press', movement: 'core' }))).toBe('core');
  });

  it('puts a complex in Other, and keeps an exercise from the Mobility section in Mobility', () => {
    expect(movementOf(exercise({ name: 'Press and squat', measure: 'rounds' }))).toBe('other');
    expect(movementOf(exercise({ name: 'Deep squat hold', category: 'mobility' }))).toBe('mobility');
  });
});

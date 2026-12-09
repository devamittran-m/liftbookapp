// Starter programs shown under "Explore". Copying one makes editable routines.
const S = (n, reps) => Array.from({ length: n }, () => ({ type: 'normal', weight: '', reps }));
const E = (id, n, reps, rest = 90) => ({ exId: id, rest, notes: '', sets: S(n, reps) });

export const PROGRAMS = [
  {
    name: 'Push Pull Legs',
    blurb: '3–6 days a week. Classic split for building muscle.',
    routines: [
      { name: 'Push', exercises: [
        E('Barbell_Bench_Press_-_Medium_Grip', 4, 8, 150), E('Incline_Dumbbell_Press', 3, 10, 120),
        E('Seated_Dumbbell_Press', 3, 10, 120), E('Side_Lateral_Raise', 3, 15, 60),
        E('Triceps_Pushdown', 3, 12, 60), E('EZ-Bar_Skullcrusher', 3, 10, 60)] },
      { name: 'Pull', exercises: [
        E('Barbell_Deadlift', 3, 5, 180), E('Pullups', 3, 8, 120), E('Bent_Over_Barbell_Row', 3, 10, 120),
        E('Face_Pull', 3, 15, 60), E('Barbell_Curl', 3, 10, 60), E('Hammer_Curls', 3, 12, 60)] },
      { name: 'Legs', exercises: [
        E('Barbell_Squat', 4, 8, 180), E('Romanian_Deadlift', 3, 10, 120), E('Leg_Press', 3, 12, 120),
        E('Lying_Leg_Curls', 3, 12, 60), E('Standing_Calf_Raises', 4, 15, 60), E('Hanging_Leg_Raise', 3, 12, 60)] },
    ],
  },
  {
    name: 'Upper / Lower',
    blurb: '4 days a week. Each muscle trained twice.',
    routines: [
      { name: 'Upper', exercises: [
        E('Barbell_Bench_Press_-_Medium_Grip', 4, 6, 150), E('Bent_Over_Barbell_Row', 4, 8, 120),
        E('Standing_Military_Press', 3, 8, 120), E('Wide-Grip_Lat_Pulldown', 3, 10, 90),
        E('Barbell_Curl', 2, 12, 60), E('Triceps_Pushdown', 2, 12, 60)] },
      { name: 'Lower', exercises: [
        E('Barbell_Squat', 4, 6, 180), E('Romanian_Deadlift', 3, 8, 120), E('Dumbbell_Lunges', 3, 10, 90),
        E('Leg_Extensions', 3, 12, 60), E('Standing_Calf_Raises', 4, 12, 60), E('Plank', 3, '', 60)] },
    ],
  },
  {
    name: 'Full Body',
    blurb: '2–3 days a week. Great for beginners.',
    routines: [
      { name: 'Full Body A', exercises: [
        E('Barbell_Squat', 3, 8, 150), E('Barbell_Bench_Press_-_Medium_Grip', 3, 8, 120),
        E('Bent_Over_Barbell_Row', 3, 8, 120), E('Plank', 3, '', 60)] },
      { name: 'Full Body B', exercises: [
        E('Barbell_Deadlift', 3, 5, 180), E('Standing_Military_Press', 3, 8, 120),
        E('Pullups', 3, 8, 120), E('Dumbbell_Lunges', 3, 10, 90)] },
    ],
  },
  {
    name: 'At Home (no equipment)',
    blurb: 'Bodyweight only, anywhere.',
    routines: [
      { name: 'Bodyweight Circuit', exercises: [
        E('Pushups', 3, 15, 60), E('Bodyweight_Squat', 3, 20, 60), E('Dips_-_Triceps_Version', 3, 10, 60),
        E('Crunches', 3, 20, 45), E('Plank', 3, '', 45)] },
    ],
  },
];

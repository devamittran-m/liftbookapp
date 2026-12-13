// Exercise pools for the planner, one per movement pattern.
// Format "ExerciseId|flags". Tier: g = gym only (barbell, machine, cable),
// d = dumbbells / kettlebells, h = bodyweight or bands.
// m = can be a main lift; p = needs a pull-up bar; X = home/dumbbell setups only; x = home only;
// k / b / s = harder on knees / lower back / shoulders (left out if you flag that area).
const raw = {
  squat: ['Barbell_Squat|gmb', 'Hack_Squat|gmk', 'Leg_Press|gm', 'Front_Barbell_Squat|gmkb', 'Smith_Machine_Squat|g',
    'Goblet_Squat|dm', 'Dumbbell_Squat|dm', 'Dumbbell_Squat_To_A_Bench|d', 'Bodyweight_Squat|hmx', 'Squats_-_With_Bands|hx'],
  hinge: ['Romanian_Deadlift|gmb', 'Barbell_Deadlift|gmb', 'Trap_Bar_Deadlift|gm', 'Barbell_Hip_Thrust|gm',
    'Stiff-Legged_Dumbbell_Deadlift|dmb', 'Kettlebell_One-Legged_Deadlift|d', 'Pull_Through|g',
    'Hyperextensions_Back_Extensions|g', 'Single_Leg_Glute_Bridge|hmX', 'Butt_Lift_Bridge|hx', 'Band_Good_Morning|hbx'],
  glute: ['Barbell_Hip_Thrust|g', 'Pull_Through|g', 'Barbell_Glute_Bridge|g', 'Kettlebell_One-Legged_Deadlift|d',
    'Single_Leg_Glute_Bridge|h', 'Butt_Lift_Bridge|hx'],
  lunge: ['Split_Squat_with_Dumbbells|d', 'Dumbbell_Rear_Lunge|d', 'Dumbbell_Step_Ups|d', 'Dumbbell_Lunges|dk',
    'Smith_Single-Leg_Split_Squat|g', 'Barbell_Walking_Lunge|gk', 'Bodyweight_Walking_Lunge|hkx', 'Step-up_with_Knee_Raise|hx'],
  legcurl: ['Lying_Leg_Curls|g', 'Seated_Leg_Curl|g', 'Standing_Leg_Curl|g', 'Ball_Leg_Curl|hX', 'Natural_Glute_Ham_Raise|h',
    'Seated_Band_Hamstring_Curl|hx'],
  legext: ['Leg_Extensions|g', 'Single-Leg_Leg_Extension|g'],
  calf: ['Standing_Calf_Raises|g', 'Seated_Calf_Raise|g', 'Calf_Press_On_The_Leg_Press_Machine|g',
    'Standing_Dumbbell_Calf_Raise|d', 'Dumbbell_Seated_One-Leg_Calf_Raise|d', 'Calf_Raises_-_With_Bands|hx'],
  hpush: ['Barbell_Bench_Press_-_Medium_Grip|gm', 'Dumbbell_Bench_Press|dm', 'Barbell_Incline_Bench_Press_-_Medium_Grip|gm',
    'Incline_Dumbbell_Press|dm', 'Machine_Bench_Press|g', 'Leverage_Incline_Chest_Press|g', 'Cable_Chest_Press|g',
    'Hammer_Grip_Incline_DB_Bench_Press|d', 'Dumbbell_Floor_Press|d', 'Pushups|hmX', 'Push-Ups_With_Feet_Elevated|hX',
    'Incline_Push-Up|hX', 'Bench_Press_-_With_Bands|hx'],
  vpush: ['Standing_Military_Press|gmsb', 'Seated_Barbell_Military_Press|gms', 'Machine_Shoulder_Military_Press|gm',
    'Seated_Cable_Shoulder_Press|g', 'Dumbbell_Shoulder_Press|dms', 'Arnold_Dumbbell_Press|ds',
    'Shoulder_Press_-_With_Bands|hmx', 'Handstand_Push-Ups|hsX'],
  hrow: ['Bent_Over_Barbell_Row|gmb', 'Seated_Cable_Rows|gm', 'T-Bar_Row_with_Handle|gb', 'Leverage_Iso_Row|g',
    'One-Arm_Dumbbell_Row|dm', 'Dumbbell_Incline_Row|dm', 'Bent_Over_Two-Dumbbell_Row|db', 'Inverted_Row|hmpX', 'Suspended_Row|hX', 'Band_Row|hmx'],
  vpull: ['Wide-Grip_Lat_Pulldown|gm', 'Close-Grip_Front_Lat_Pulldown|g', 'Underhand_Cable_Pulldowns|g', 'V-Bar_Pulldown|g',
    'One_Arm_Lat_Pulldown|g', 'Pullups|hmp', 'Chin-Up|hmp', 'Band_Assisted_Pull-Up|hpX', 'Band_Lat_Pulldown|hmx'],
  fly: ['Cable_Crossover|g', 'Butterfly|g', 'Low_Cable_Crossover|g', 'Incline_Cable_Flye|g', 'Dumbbell_Flyes|d',
    'Incline_Dumbbell_Flyes|d', 'Push-Up_Wide|hx'],
  lat: ['Cable_Seated_Lateral_Raise|g', 'Side_Lateral_Raise|d', 'Seated_Side_Lateral_Raise|d', 'One-Arm_Incline_Lateral_Raise|d',
    'Lateral_Raise_-_With_Bands|hx'],
  rear: ['Face_Pull|g', 'Cable_Rear_Delt_Fly|g', 'Reverse_Machine_Flyes|g', 'Reverse_Flyes|d', 'Seated_Bent-Over_Rear_Delt_Raise|d',
    'Back_Flyes_-_With_Bands|hx', 'Band_Pull_Apart|hx'],
  bi: ['Barbell_Curl|g', 'EZ-Bar_Curl|g', 'Preacher_Curl|g', 'Standing_Biceps_Cable_Curl|g', 'Cable_Hammer_Curls_-_Rope_Attachment|g',
    'Dumbbell_Bicep_Curl|d', 'Hammer_Curls|d', 'Incline_Dumbbell_Curl|d', 'Concentration_Curls|d', 'Chin-Up|hp', 'Band_Biceps_Curl|hx'],
  tri: ['Triceps_Pushdown_-_Rope_Attachment|g', 'Triceps_Pushdown|g', 'Cable_Rope_Overhead_Triceps_Extension|g',
    'EZ-Bar_Skullcrusher|g', 'Close-Grip_Barbell_Bench_Press|g', 'Standing_Dumbbell_Triceps_Extension|d',
    'Lying_Dumbbell_Tricep_Extension|d', 'Tricep_Dumbbell_Kickback|d', 'Push-Ups_-_Close_Triceps_Position|hX',
    'Band_Skull_Crusher|hx', 'Bench_Dips|hsX'],
  core: ['Cable_Crunch|g', 'Pallof_Press|g', 'Hanging_Leg_Raise|hp', 'Ab_Roller|d', 'Plank|h', 'Dead_Bug|h', 'Reverse_Crunch|h',
    'Crunches|h'],
};

export const POOLS = Object.fromEntries(Object.entries(raw).map(([k, list]) => [k, list.map(s => {
  const [id, f] = s.split('|');
  return { id, tier: f[0], main: f.includes('m'), bar: f.includes('p'), k: f.includes('k'), b: f.includes('b'), s: f.includes('s'), noGym: f.includes('X') || f.includes('x'), homeOnly: f.includes('x') };
})]));

// Muscle group each pattern trains most (for priority muscles and volume)
export const PATTERN_GROUP = {
  squat: 'Legs', hinge: 'Legs', glute: 'Glutes', lunge: 'Legs', legcurl: 'Legs', legext: 'Legs', calf: 'Legs',
  hpush: 'Chest', fly: 'Chest', vpush: 'Shoulders', lat: 'Shoulders', rear: 'Shoulders',
  hrow: 'Back', vpull: 'Back', bi: 'Arms', tri: 'Arms', core: 'Core',
};
export const PRIORITY_EXTRA = { Chest: 'fly', Back: 'hrow', Shoulders: 'lat', Arms: 'bi', Legs: 'legcurl', Glutes: 'glute', Core: 'core' };

// Session templates: [pattern, role, base sets]. Roles: M main lift, S second compound, I isolation.
export const SESSIONS = {
  fbA: { name: 'Full Body A', slots: [['squat', 'M', 3], ['hpush', 'M', 3], ['hrow', 'S', 3], ['legcurl', 'I', 2], ['lat', 'I', 2], ['core', 'I', 2]] },
  fbB: { name: 'Full Body B', slots: [['hinge', 'M', 3], ['vpull', 'M', 3], ['vpush', 'S', 3], ['lunge', 'S', 2], ['bi', 'I', 2], ['tri', 'I', 2]] },
  fbC: { name: 'Full Body C', slots: [['squat', 'S', 3], ['hpush', 'S', 3], ['vpull', 'S', 3], ['glute', 'I', 2], ['rear', 'I', 2], ['calf', 'I', 2]] },
  upA: { name: 'Upper A', slots: [['hpush', 'M', 3], ['hrow', 'M', 3], ['vpush', 'S', 3], ['vpull', 'S', 3], ['lat', 'I', 2], ['tri', 'I', 2], ['bi', 'I', 2]] },
  upB: { name: 'Upper B', slots: [['vpull', 'M', 3], ['hpush', 'S', 3], ['hrow', 'S', 3], ['fly', 'I', 2], ['rear', 'I', 2], ['bi', 'I', 2], ['tri', 'I', 2]] },
  loA: { name: 'Lower A', slots: [['squat', 'M', 3], ['hinge', 'S', 3], ['legext', 'I', 2], ['legcurl', 'I', 3], ['calf', 'I', 3], ['core', 'I', 2]] },
  loB: { name: 'Lower B', slots: [['hinge', 'M', 3], ['lunge', 'S', 3], ['squat', 'S', 2], ['legcurl', 'I', 2], ['calf', 'I', 3], ['core', 'I', 2]] },
  push: { name: 'Push', slots: [['hpush', 'M', 3], ['vpush', 'S', 3], ['hpush', 'S', 3], ['fly', 'I', 2], ['lat', 'I', 3], ['tri', 'I', 3]] },
  pull: { name: 'Pull', slots: [['vpull', 'M', 3], ['hrow', 'S', 3], ['hrow', 'S', 2], ['rear', 'I', 3], ['bi', 'I', 3], ['bi', 'I', 2]] },
  legs: { name: 'Legs', slots: [['squat', 'M', 3], ['hinge', 'S', 3], ['lunge', 'S', 2], ['legcurl', 'I', 3], ['calf', 'I', 3], ['core', 'I', 2]] },
};

// Split per training days. Weekdays: 0 = Mon … 6 = Sun
export const SPLITS = {
  2: { name: 'Full body ×2', days: [['fbA', 0], ['fbB', 3]] },
  3: { name: 'Full body ×3', days: [['fbA', 0], ['fbB', 2], ['fbC', 4]] },
  4: { name: 'Upper / Lower', days: [['upA', 0], ['loA', 1], ['upB', 3], ['loB', 4]] },
  5: { name: 'Upper / Lower + Push / Pull / Legs', days: [['upA', 0], ['loA', 1], ['push', 3], ['pull', 4], ['loB', 5]] },
  6: { name: 'Push / Pull / Legs ×2', days: [['push', 0], ['pull', 1], ['legs', 2], ['push', 3], ['pull', 4], ['loB', 5]] },
};

// Rep ranges per block phase. [main, second, isolation]
export const PHASES = {
  physique: [
    { name: 'Hypertrophy', blurb: 'Moderate weights, 6–15 reps. Builds the base.', reps: [[6, 10], [8, 12], [10, 15]] },
    { name: 'Strength focus', blurb: 'Heavier main lifts, 4–6 reps, to drive strength.', reps: [[4, 6], [6, 10], [8, 12]] },
    { name: 'High-rep', blurb: 'Lighter weights, more reps. New stimulus, easier on joints.', reps: [[8, 12], [10, 15], [12, 20]] },
  ],
  strength: [
    { name: 'Volume', blurb: 'More sets of 6–8 to build muscle for strength.', reps: [[6, 8], [8, 10], [10, 12]] },
    { name: 'Strength', blurb: 'Heavy 3–5 rep sets on the main lifts.', reps: [[3, 5], [5, 8], [8, 12]] },
    { name: 'Intensity', blurb: 'Heaviest phase: 2–4 reps on main lifts.', reps: [[2, 4], [4, 6], [8, 12]] },
  ],
  fitness: [
    { name: 'Base', blurb: 'Balanced 8–12 reps.', reps: [[8, 12], [10, 12], [12, 15]] },
    { name: 'Strength', blurb: 'A bit heavier: 6–10 reps.', reps: [[6, 8], [8, 10], [10, 12]] },
    { name: 'Endurance', blurb: 'Lighter, 12–20 reps, shorter rests.', reps: [[10, 15], [12, 15], [15, 20]] },
  ],
};

export const CARDIO = {
  walking: { id: 'Walking_Treadmill', name: 'Brisk walk (incline if on a treadmill)' },
  cycling: { id: 'Bicycling_Stationary', name: 'Cycling' },
  rowing: { id: 'Rowing_Stationary', name: 'Rowing' },
  elliptical: { id: 'Elliptical_Trainer', name: 'Elliptical' },
  running: { id: 'Jogging_Treadmill', name: 'Easy run' },
};

export const SOURCES = [
  ['Weekly sets: ≥10 hard sets per muscle per week works better than fewer; more helps with diminishing returns.', 'Schoenfeld et al. 2017, J Sports Sci; Pelland et al. 2024 (meta-regression)', 'https://sportrxiv.org/index.php/server/preprint/view/537'],
  ['Frequency: train each muscle at least twice a week.', 'Schoenfeld, Ogborn & Krieger 2016, Sports Med', 'https://pubmed.ncbi.nlm.nih.gov/27102172/'],
  ['Rep ranges: muscle grows similarly from about 6 to 30 reps if sets are hard; heavy loads build the most max strength.', 'Schoenfeld et al. 2017, JSCR; ACSM 2026 position stand', 'https://pubmed.ncbi.nlm.nih.gov/28834797/'],
  ['Effort: stopping 1–3 reps short of failure gives nearly the same growth as failure, with less fatigue.', 'Refalo et al. 2023, Sports Med; Robinson et al. 2024', 'https://pubmed.ncbi.nlm.nih.gov/36334240/'],
  ['Rest: more than 60–90 s between sets helps growth slightly; longer rests suit heavy compound lifts.', 'Singer et al. 2024, Front Sports Act Living', 'https://pubmed.ncbi.nlm.nih.gov/39205815/'],
  ['Exercise rotation: change exercises systematically every few weeks; random daily changes can hurt progress.', 'Kassiano et al. 2022, JSCR', 'https://pubmed.ncbi.nlm.nih.gov/35438660/'],
  ['Deloads: coaches commonly use a lighter week every 4–6 weeks.', 'Bell et al. 2023, Delphi consensus, Sports Med Open', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10511399/'],
  ['Fat loss: lose about 0.5–1% of body weight per week to keep muscle; slower when lean.', 'Helms et al. 2014, JISSN', 'https://link.springer.com/article/10.1186/1550-2783-11-20'],
  ['Protein: ~1.6 g/kg/day maximises gains; 1.8–2.7 g/kg/day helps keep muscle in a deficit.', 'Morton et al. 2018, BJSM; Phillips 2014', 'https://pubmed.ncbi.nlm.nih.gov/28698222/'],
  ['Muscle gain: aim for +0.25–0.5% body weight per week; bigger surpluses mostly add fat.', 'Iraki et al. 2019; Helms et al. 2023 (5% vs 15% surplus)', 'https://pubmed.ncbi.nlm.nih.gov/37914977/'],
  ['Calories: Mifflin-St Jeor is the most reliable everyday equation for resting energy use.', 'Frankenfield et al. 2005, J Am Diet Assoc', 'https://pure.psu.edu/en/publications/comparison-of-predictive-equations-for-resting-metabolic-rate-in-/'],
  ['Cardio: doing it alongside lifting does not reduce muscle or strength gains; keep it apart from leg days if possible.', 'Schumann et al. 2022, Sports Med', 'https://pubmed.ncbi.nlm.nih.gov/34757594/'],
  ['Health baseline: 150–300 min/week of moderate activity plus strength work on 2+ days.', 'WHO 2020 guidelines', 'https://www.ncbi.nlm.nih.gov/books/NBK566048/'],
];

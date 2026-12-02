import type { ReminderKind } from "../types";

export interface ExerciseStep {
  title: string;
  instruction: string;
}

export interface GuidedExercise {
  id: string;
  kind: Extract<ReminderKind, "blink" | "posture">;
  name: string;
  steps: ExerciseStep[];
}

export const EYE_EXERCISES: GuidedExercise[] = [
  {
    id: "eye-20-20-20",
    kind: "blink",
    name: "20-20-20 Focus Shift",
    steps: [
      {
        title: "Look 20 ft away",
        instruction:
          "Lift your gaze off the screen toward a distant window or wall.",
      },
      {
        title: "Soften your focus",
        instruction:
          "Let your eyes relax on a far object without squinting or straining.",
      },
      {
        title: "Full gentle blinks",
        instruction:
          "Blink slowly 5 times to spread a fresh tear film across both eyes.",
      },
    ],
  },
  {
    id: "eye-slow-blinks",
    kind: "blink",
    name: "Slow Blink Reset",
    steps: [
      {
        title: "Close eyes lightly",
        instruction:
          "Rest your eyelids closed for two slow counts without squeezing.",
      },
      {
        title: "Open and scan",
        instruction:
          "Open smoothly and glance left to right across the room.",
      },
      {
        title: "Repeat slow blinks",
        instruction:
          "Complete 4 deliberate, unhurried blinks before looking back.",
      },
    ],
  },
  {
    id: "eye-palming",
    kind: "blink",
    name: "Warm Palming",
    steps: [
      {
        title: "Warm your palms",
        instruction:
          "Rub your hands together briskly for a few seconds until warm.",
      },
      {
        title: "Cup over closed eyes",
        instruction:
          "Gently cup your palms over closed eyes without pressing the eyeballs.",
      },
      {
        title: "Breathe in darkness",
        instruction:
          "Take two slow breaths in the dark, then lower hands and open slowly.",
      },
    ],
  },
];

export const POSTURE_EXERCISES: GuidedExercise[] = [
  {
    id: "posture-chin-tucks",
    kind: "posture",
    name: "Cervical Chin Tucks",
    steps: [
      {
        title: "Stand tall",
        instruction:
          "Step back from your desk with feet hip-width apart and gaze level.",
      },
      {
        title: "Glide chin straight back",
        instruction:
          "Gently draw your chin backward like making a subtle double chin, keeping eyes horizontal.",
      },
      {
        title: "Hold & release",
        instruction:
          "Hold the lengthened neck position for 5 seconds, then relax and repeat 3 times.",
      },
    ],
  },
  {
    id: "posture-shoulder-rolls",
    kind: "posture",
    name: "Shoulder Blade Rolls",
    steps: [
      {
        title: "Drop arms loosely",
        instruction:
          "Let your arms hang naturally at your sides and unclench your jaw.",
      },
      {
        title: "Roll up and back",
        instruction:
          "Lift shoulders toward your ears, squeeze shoulder blades together, and sweep down.",
      },
      {
        title: "Open chest",
        instruction:
          "Clasp hands behind your lower back for 10 seconds to open your collarbones.",
      },
    ],
  },
  {
    id: "posture-lumbar-stretch",
    kind: "posture",
    name: "Standing Lumbar Stretch",
    steps: [
      {
        title: "Hands on lower back",
        instruction:
          "Place both palms gently against the small of your lower back, fingers pointing down.",
      },
      {
        title: "Gentle extension",
        instruction:
          "Support your spine and lean back slightly until you feel a mild front-hip stretch.",
      },
      {
        title: "Reset neutral spine",
        instruction:
          "Return upright slowly and take two deep breaths into your ribcage.",
      },
    ],
  },
  {
    id: "posture-calf-stretch",
    kind: "posture",
    name: "Standing Calf & Hip Stretch",
    steps: [
      {
        title: "Stagger your stance",
        instruction:
          "Step one foot back behind you, keeping both heels flat and toes pointing forward.",
      },
      {
        title: "Bend front knee",
        instruction:
          "Shift weight slightly forward until you feel an even stretch along the back calf.",
      },
      {
        title: "Switch sides",
        instruction:
          "Hold for 15 seconds, then step the other foot back to balance both legs.",
      },
    ],
  },
];

const WATER_EXERCISE: GuidedExercise = {
  id: "water-sip",
  kind: "blink", // fallback placeholder not used when kind === "water"
  name: "Hydration Check",
  steps: [
    {
      title: "Drink a few sips",
      instruction: "Take 3–4 steady sips of water and relax your shoulders.",
    },
  ],
};

/**
 * Deterministically picks an exercise rotation based on today's count
 * (or index) so users cycle cleanly through drills without jarring repeats.
 */
export function selectExercise(
  kind: ReminderKind,
  seed = 0,
): GuidedExercise | null {
  if (kind === "blink") {
    const idx = Math.abs(seed) % EYE_EXERCISES.length;
    return EYE_EXERCISES[idx];
  }
  if (kind === "posture") {
    const idx = Math.abs(seed) % POSTURE_EXERCISES.length;
    return POSTURE_EXERCISES[idx];
  }
  return null;
}

export function getActiveStepIndex(
  steps: ExerciseStep[],
  remainingSeconds: number,
  totalSeconds: number,
): number {
  if (steps.length <= 1 || totalSeconds <= 0) return 0;
  const elapsed = Math.max(0, totalSeconds - remainingSeconds);
  const ratio = Math.min(0.9999, elapsed / totalSeconds);
  return Math.min(steps.length - 1, Math.floor(ratio * steps.length));
}

export { WATER_EXERCISE };

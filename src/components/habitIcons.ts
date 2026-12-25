import {
  AlarmClock, Apple, AudioLines, Ban, Banknote, Bath, Bed, Bike, BookOpen, Brain, Brush, Camera, CigaretteOff, Code, Coffee,
  CookingPot, Dog, Droplets, Dumbbell, Flower2, Footprints, GlassWater, Guitar, HeartPulse, Languages, Leaf,
  type LucideIcon, Moon, Music, Notebook, Pencil, PersonStanding, Phone, Pill, Salad, Sandwich, Smartphone, Sparkles, Sun,
} from 'lucide-react';

/** Names are saved with habits, so add to this list but do not rename. */
export const HABIT_ICONS: Record<string, LucideIcon> = {
  sun: Sun, moon: Moon, alarm: AlarmClock, bed: Bed, dumbbell: Dumbbell, footprints: Footprints, bike: Bike,
  stretch: PersonStanding, heart: HeartPulse, water: GlassWater, droplets: Droplets, coffee: Coffee, breakfast: Sandwich,
  salad: Salad, apple: Apple, cooking: CookingPot, pill: Pill, bath: Bath, book: BookOpen, notebook: Notebook, pencil: Pencil,
  code: Code, brain: Brain, languages: Languages, guitar: Guitar, music: Music, brush: Brush, camera: Camera, flower: Flower2,
  leaf: Leaf, dog: Dog, phone: Phone, 'less-phone': Smartphone, 'no-smoking': CigaretteOff, avoid: Ban, money: Banknote, tidy: Sparkles, line: AudioLines,
};

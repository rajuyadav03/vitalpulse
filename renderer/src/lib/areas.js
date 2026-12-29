import { Brain, Droplet, Eye, Hand, Zap } from 'lucide-react';
import { Neck, Shoulders, Spine } from '../components/icons';

/** What can bother you at a desk, and the stretch that shows it on the figure. */
export const AREAS = [
    { id: 'eyes', name: 'Tired or dry eyes', icon: Eye, move: 'stand' },
    { id: 'neck', name: 'Stiff neck', icon: Neck, move: 'neckTilt' },
    { id: 'shoulders', name: 'Tight shoulders', icon: Shoulders, move: 'shoulderRoll' },
    { id: 'back', name: 'Lower back pain', icon: Spine, move: 'backBend' },
    { id: 'wrists', name: 'Sore wrists', icon: Hand, move: 'wristBend' },
    { id: 'energy', name: 'Low energy', icon: Zap, move: 'march' },
    { id: 'stress', name: 'Stress', icon: Brain, move: 'reach' },
    { id: 'water', name: 'I forget to drink', icon: Droplet, move: 'stand' },
];

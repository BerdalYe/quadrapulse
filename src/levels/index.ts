import type { LevelData } from './types';
import easy from './data/neon-meadow.json';
import normal from './data/circuit-breaker.json';
import hard from './data/voltage-spire.json';

export const LEVELS: LevelData[] = [easy as LevelData, normal as LevelData, hard as LevelData];

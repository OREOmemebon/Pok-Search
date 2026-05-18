export interface PokemonSummary {
  id: number;
  speciesId?: number;
  name: string; // English name (internal)
  japaneseName: string;
  types: string[];
  sprite: string;
  height?: number;
  weight?: number;
  baseStats?: Record<string, number>;
}

export type SortOption = 'id' | 'name' | 'hp' | 'attack' | 'defense' | 'special-attack' | 'special-defense' | 'speed' | 'height' | 'weight';

export interface PokemonDetail extends PokemonSummary {
  height: number;
  weight: number;
  abilities: string[];
  stats: {
    name: string;
    value: number;
  }[];
  flavorText: string;
  genus: string;
  moves: string[];
  locations: string[];
}

export interface SearchFilters {
  query: string;
  types: string[];
  abilities: string[];
  moves: string[];
}

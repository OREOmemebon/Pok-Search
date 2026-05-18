import axios from 'axios';
import { PokemonSummary, PokemonDetail } from '../types/pokemon';

const POKE_API_BASE = 'https://pokeapi.co/api/v2';

// Cache for Japanese names and other basic data
let pokemonListCache: PokemonSummary[] = [];

export const pokemonService = {
  async getAllPokemon(): Promise<PokemonSummary[]> {
    if (pokemonListCache.length > 0) return pokemonListCache;

    try {
      // Fetch pokemon list and species list in parallel
      const [pokemonRes, speciesRes] = await Promise.all([
        axios.get(`${POKE_API_BASE}/pokemon?limit=2000`),
        axios.get(`${POKE_API_BASE}/pokemon-species?limit=1025`)
      ]);

      const speciesList = speciesRes.data.results.map((s: any, index: number) => ({
        name: s.name,
        id: index + 1
      }));
      const speciesNameMap: Record<string, number> = {};
      speciesList.forEach((s: any) => {
        speciesNameMap[s.name] = s.id;
      });

      const results = pokemonRes.data.results;
      const summaries: PokemonSummary[] = results
        .map((p: any) => {
          const parts = p.url.split('/');
          const id = parseInt(parts[parts.length - 2]);
          
          let speciesId = id;
          if (id >= 10000) {
            // Try to find base species from name prefix
            const nameParts = p.name.split('-');
            for (let len = nameParts.length - 1; len > 0; len--) {
              const prefix = nameParts.slice(0, len).join('-');
              if (speciesNameMap[prefix]) {
                speciesId = speciesNameMap[prefix];
                break;
              }
            }
          }

          return {
            id,
            name: p.name,
            speciesId,
            japaneseName: '',
            types: [],
            sprite: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`,
          } as PokemonSummary;
        })
        .filter(p => {
          // Filter out redundant variants that are basically visual clones or specific to battle mechanics
          const name = p.name;
          return !name.includes('totem') && 
                 !name.includes('-cap') && 
                 !name.includes('-starter') &&
                 !name.includes('-original') && 
                 !name.includes('-construct') &&
                 !name.includes('-battle-bond') &&
                 !name.includes('-eternal');
        });

      pokemonListCache = summaries;
      return summaries;
    } catch (error) {
      console.error('Failed to fetch pokemon list', error);
      return [];
    }
  },

  async getPokemonMetadataBatch(ids: number[]): Promise<Record<number, Partial<PokemonSummary>>> {
    const metadata: Record<number, Partial<PokemonSummary>> = {};
    const batchSize = 20;
    
    for (let i = 0; i < ids.length; i += batchSize) {
      const batch = ids.slice(i, i + batchSize);
      await Promise.all(batch.map(async (id) => {
        try {
          const pRes = await axios.get(`${POKE_API_BASE}/pokemon/${id}`);
          const pData = pRes.data;
          
          const sRes = await axios.get(pData.species.url);
          const sData = sRes.data;
          
          const jpName = sData.names.find((n: any) => n.language.name === 'ja-Hrkt')?.name || 
                        sData.names.find((n: any) => n.language.name === 'ja')?.name;
          
          const baseStats: Record<string, number> = {};
          pData.stats.forEach((s: any) => {
            baseStats[s.stat.name] = s.base_stat;
          });

          metadata[id] = {
            japaneseName: jpName || '',
            height: pData.height,
            weight: pData.weight,
            baseStats,
            types: pData.types.map((t: any) => t.type.name),
          };
        } catch (e) {
          console.error(`Failed to fetch metadata for pokemon ${id}`, e);
        }
      }));
    }
    return metadata;
  },

  async getJapaneseNames(ids: number[]): Promise<Record<number, string>> {
    const names: Record<number, string> = {};
    const batchSize = 10;
    
    for (let i = 0; i < ids.length; i += batchSize) {
      const batch = ids.slice(i, i + batchSize);
      await Promise.all(batch.map(async (id) => {
        try {
          if (id < 10000) {
            const res = await axios.get(`${POKE_API_BASE}/pokemon-species/${id}`);
            const jpName = res.data.names.find((n: any) => n.language.name === 'ja-Hrkt')?.name || 
                          res.data.names.find((n: any) => n.language.name === 'ja')?.name;
            if (jpName) names[id] = jpName;
          } else {
            // For variants, we need to fetch the pokemon record find its species
            const pRes = await axios.get(`${POKE_API_BASE}/pokemon/${id}`);
            const speciesUrl = pRes.data.species.url;
            const sRes = await axios.get(speciesUrl);
            const jpName = sRes.data.names.find((n: any) => n.language.name === 'ja-Hrkt')?.name || 
                          sRes.data.names.find((n: any) => n.language.name === 'ja')?.name;
            
            // Add variant suffix from the name
            const variantSuffix = pRes.data.name.split('-').slice(1).join(' ');
            if (jpName) {
              names[id] = jpName; // We will handle the suffix in the UI component for consistency
            }
          }
        } catch (e) {
          console.error(`Failed to fetch species for pokemon ${id}`, e);
        }
      }));
    }
    return names;
  },

  async getPokemonDetail(id: number): Promise<PokemonDetail | null> {
    try {
      const pokemonRes = await axios.get(`${POKE_API_BASE}/pokemon/${id}`);
      const data = pokemonRes.data;
      
      const speciesRes = await axios.get(data.species.url);
      const species = speciesRes.data;

      const japaneseName = species.names.find((n: any) => n.language.name === 'ja-Hrkt')?.name || 
                          species.names.find((n: any) => n.language.name === 'ja')?.name;

      const displayJPName = japaneseName || data.name;

      const types = data.types.map((t: any) => t.type.name);
      
      // Fetch japanese ability and move names
      const [abilities, moves] = await Promise.all([
        Promise.all(data.abilities.map(async (a: any) => {
          try {
            const res = await axios.get(a.ability.url);
            return res.data.names.find((n: any) => n.language.name === 'ja-Hrkt')?.name || 
                   res.data.names.find((n: any) => n.language.name === 'ja')?.name || a.ability.name;
          } catch { return a.ability.name; }
        })),
        Promise.all(data.moves.slice(0, 20).map(async (m: any) => {
          try {
            const res = await axios.get(m.move.url);
            return res.data.names.find((n: any) => n.language.name === 'ja-Hrkt')?.name || 
                   res.data.names.find((n: any) => n.language.name === 'ja')?.name || m.move.name;
          } catch { return m.move.name; }
        }))
      ]);

      const stats = data.stats.map((s: any) => ({
        name: s.stat.name,
        value: s.base_stat
      }));

      const flavorText = species.flavor_text_entries.find((f: any) => f.language.name === 'ja-Hrkt')?.flavor_text ||
                         species.flavor_text_entries.find((f: any) => f.language.name === 'ja')?.flavor_text ||
                         species.flavor_text_entries.find((f: any) => f.language.name === 'en')?.flavor_text;

      const genus = species.genera.find((g: any) => g.language.name === 'ja-Hrkt')?.genus ||
                    species.genera.find((g: any) => g.language.name === 'ja')?.genus;

      // Fetch location area encounters
      let locations: string[] = [];
      try {
        const locRes = await axios.get(data.location_area_encounters);
        locations = locRes.data.map((l: any) => {
          const name = l.location_area.name.replace(/-/g, ' ');
          return name.charAt(0).toUpperCase() + name.slice(1);
        }).slice(0, 5);
      } catch (e) {
        console.error("Loc fetch fail", e);
      }

      return {
        id: data.id,
        name: data.name,
        japaneseName: displayJPName,
        types,
        sprite: data.sprites.other['official-artwork'].front_default || data.sprites.front_default,
        height: data.height,
        weight: data.weight,
        abilities,
        stats,
        flavorText: flavorText || '',
        genus: genus || '',
        moves,
        locations
      };
    } catch (error) {
      console.error(`Failed to fetch detail for ${id}`, error);
      return null;
    }
  },

  async getAllTypes(): Promise<{name: string, url: string}[]> {
    const res = await axios.get(`${POKE_API_BASE}/type?limit=20`);
    return res.data.results;
  },

  async getPokemonByAbility(abilityName: string): Promise<number[]> {
    try {
      const slug = abilityName.toLowerCase().replace(/\s+/g, '-');
      const res = await axios.get(`${POKE_API_BASE}/ability/${slug}`);
      return res.data.pokemon.map((p: any) => {
        const parts = p.pokemon.url.split('/');
        return parseInt(parts[parts.length - 2]);
      });
    } catch (e) {
      console.warn(`Ability ${abilityName} not found or error`, e);
      return [];
    }
  },

  async getPokemonByMove(moveName: string): Promise<number[]> {
    const res = await axios.get(`${POKE_API_BASE}/move/${moveName}`);
    return res.data.learned_by_pokemon.map((p: any) => {
      const parts = p.url.split('/');
      return parseInt(parts[parts.length - 2]);
    });
  }
};

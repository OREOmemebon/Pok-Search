/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Filter, Loader2, Info, ChevronRight, X, Layers, Zap, SearchCode, Sparkles, Brain, MapPin, Sun, Moon, ArrowUpDown } from 'lucide-react';
import { pokemonService } from './services/pokemon';
import { PokemonSummary, PokemonDetail, SortOption } from './types/pokemon';
import axios from 'axios';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Map of internal English names to Japanese translations
const TYPE_JP: Record<string, string> = {
  normal: 'ノーマル', fire: 'ほのお', water: 'みず', grass: 'くさ',
  electric: 'でんき', ice: 'こおり', fighting: 'かくとう', poison: 'どく',
  ground: 'じめん', flying: 'ひこう', psychic: 'エスパー', bug: 'むし',
  rock: 'いわ', ghost: 'ゴースト', dragon: 'ドラゴン', steel: 'はがね',
  fairy: 'フェアリー', dark: 'あく'
};

const TYPE_COLORS: Record<string, string> = {
  normal: 'bg-gray-400', fire: 'bg-red-500', water: 'bg-blue-500', grass: 'bg-green-500',
  electric: 'bg-yellow-400', ice: 'bg-cyan-300', fighting: 'bg-orange-700', poison: 'bg-purple-500',
  ground: 'bg-amber-600', flying: 'bg-sky-400', psychic: 'bg-pink-500', bug: 'bg-lime-500',
  rock: 'bg-stone-500', ghost: 'bg-indigo-700', dragon: 'bg-indigo-500', steel: 'bg-slate-400',
  fairy: 'bg-pink-300', dark: 'bg-neutral-800'
};

const STAT_JP: Record<string, string> = {
  hp: 'HP',
  attack: 'こうげき',
  defense: 'ぼうぎょ',
  'special-attack': 'とくこう',
  'special-defense': 'とくぼう',
  speed: 'すばやさ'
};

const STAT_COLORS: Record<string, string> = {
  hp: 'bg-rose-500',
  attack: 'bg-orange-500',
  defense: 'bg-amber-500',
  'special-attack': 'bg-sky-500',
  'special-defense': 'bg-emerald-500',
  speed: 'bg-pink-500'
};

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'id', label: '図鑑番号順' },
  { value: 'name', label: '50音順' },
  { value: 'hp', label: 'HP順' },
  { value: 'attack', label: 'こうげき順' },
  { value: 'defense', label: 'ぼうぎょ順' },
  { value: 'special-attack', label: 'とくこう順' },
  { value: 'special-defense', label: 'とくぼう順' },
  { value: 'speed', label: 'すばやさ順' },
  { value: 'height', label: '高さ順' },
  { value: 'weight', label: '重さ順' },
];

export default function App() {
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [allPokemon, setAllPokemon] = useState<PokemonSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDetail, setSelectedDetail] = useState<PokemonDetail | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [jpNamesMapping, setJpNamesMapping] = useState<Record<number, string>>({});
  const [availableTypes, setAvailableTypes] = useState<{name: string, url: string}[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [typesPokemonMap, setTypesPokemonMap] = useState<Record<string, number[]>>({});
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isAbilityFilterOpen, setIsAbilityFilterOpen] = useState(false);
  const [displayLimit, setDisplayLimit] = useState(60);
  const [abilitySearch, setAbilitySearch] = useState('');
  const [abilityResults, setAbilityResults] = useState<number[] | null>(null);
  const [isAbilitySearching, setIsAbilitySearching] = useState(false);
  const [pokeballRotation, setPokeballRotation] = useState(0);
  const [showVariants, setShowVariants] = useState(false);
  const [isGoJuOnOpen, setIsGoJuOnOpen] = useState(false);
  const [selectedChars, setSelectedChars] = useState<string[]>([]);
  const [currentSort, setCurrentSort] = useState<SortOption>('id');
  const [isSortOpen, setIsSortOpen] = useState(false);

  const resetAll = () => {
    setPokeballRotation(prev => prev + 720);
    setSelectedTypes([]);
    setAbilityResults(null);
    setAbilitySearch('');
    setSearchQuery('');
    setDisplayLimit(60);
    setIsFilterOpen(false);
    setIsAbilityFilterOpen(false);
    setIsGoJuOnOpen(false);
    setSelectedChars([]);
    setShowVariants(false);
    setCurrentSort('id');
  };

  useEffect(() => {
    const init = async () => {
      const [data, types] = await Promise.all([
        pokemonService.getAllPokemon(),
        pokemonService.getAllTypes()
      ]);
      setAllPokemon(data);
      setAvailableTypes(types.filter(t => !['unknown', 'shadow'].includes(t.name)));
      setIsLoading(false);

      // Helper to update allPokemon with metadata
      const applyMetadata = (metadata: Record<number, Partial<PokemonSummary>>) => {
        setAllPokemon(prev => prev.map(p => {
          const meta = metadata[p.id];
          if (meta) {
            return { ...p, ...meta };
          }
          return p;
        }));
        
        // Also update jpNamesMapping for existing components that rely on it
        const newNames: Record<number, string> = {};
        Object.entries(metadata).forEach(([id, meta]) => {
          if (meta.japaneseName) newNames[Number(id)] = meta.japaneseName;
        });
        setJpNamesMapping(prev => ({ ...prev, ...newNames }));
      };

      // Start fetching metadata in background
      const initialIds = data.slice(0, 151).map(p => p.id);
      const initialMeta = await pokemonService.getPokemonMetadataBatch(initialIds);
      applyMetadata(initialMeta);
      
      // Gradually fetch more in the background
      const fetchRemaining = async () => {
        for (let i = 151; i < data.length; i += 40) {
          const batch = data.slice(i, i + 40).map(p => p.id);
          const newMeta = await pokemonService.getPokemonMetadataBatch(batch);
          applyMetadata(newMeta);
        }
      };
      setTimeout(fetchRemaining, 1000);
    };
    init();
  }, []);

  const handleTypeToggle = async (typeName: string) => {
    setSelectedTypes(prev => {
      if (prev.includes(typeName)) return prev.filter(t => t !== typeName);
      return [...prev, typeName];
    });

    if (!typesPokemonMap[typeName]) {
      try {
        const res = await axios.get(`https://pokeapi.co/api/v2/type/${typeName}`);
        const ids = res.data.pokemon.map((p: any) => {
          const urlParts = p.pokemon.url.split('/');
          return parseInt(urlParts[urlParts.length - 2]);
        });
        setTypesPokemonMap(prev => ({ ...prev, [typeName]: ids }));
      } catch (e) {
        console.error("Failed to fetch type pokemon", e);
      }
    }
  };

  const handleAbilitySearch = async (e?: React.FormEvent, overrideSearch?: string) => {
    if (e) e.preventDefault();
    
    const searchTerm = overrideSearch || abilitySearch;
    
    if (!searchTerm.trim()) {
      setAbilityResults(null);
      return;
    }
    
    setIsAbilitySearching(true);
    try {
      // Check if input contains Japanese characters OR spaces OR Uppercase (likely a name, not a slug)
      const isNaturalLanguage = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/.test(searchTerm) || 
                                 /\s/.test(searchTerm) || 
                                 /[A-Z]/.test(searchTerm);
      
      let targetAbility = searchTerm.toLowerCase().replace(/\s+/g, '-').trim();

      if (isNaturalLanguage) {
        setAbilityResults(null); 
        const aiRes = await axios.post('/api/ai/resolve-ability', { query: searchTerm });
        if (aiRes.data.abilityName) {
          targetAbility = aiRes.data.abilityName;
          const jpName = aiRes.data.japaneseName;
          setAbilitySearch(jpName || searchTerm);
        } else {
          setAbilityResults([]);
          setIsAbilitySearching(false);
          return;
        }
      }

      const res = await pokemonService.getPokemonByAbility(targetAbility);
      setAbilityResults(res);
      setDisplayLimit(60);
      setIsAbilityFilterOpen(false); // Close menu after search to show results
    } catch (e) {
      console.error("Ability search failed", e);
      setAbilityResults([]);
    } finally {
      setIsAbilitySearching(false);
    }
  };

  const filteredPokemon = useMemo(() => {
    let result = allPokemon;

    // Filter by variants
    if (!showVariants) {
      result = result.filter(p => p.id < 10000);
    }

    // Ability filter
    if (abilityResults !== null) {
      result = result.filter(p => abilityResults.includes(p.id));
    }

    // Filter by type (Intersection)
    if (selectedTypes.length > 0) {
      const typeSets = selectedTypes.map(t => new Set(typesPokemonMap[t] || []));
      // Only filter if we have data for the types
      if (typeSets.every(set => set.size > 0)) {
        result = result.filter(p => typeSets.every(set => set.has(p.id)));
      }
    }

    // GoJuOn Filter (All selected characters must be present)
    if (selectedChars.length > 0) {
      result = result.filter(p => {
        const jpName = jpNamesMapping[p.id] || jpNamesMapping[p.speciesId || p.id] || '';
        const enName = p.name;
        
        let targetName = jpName;
        if (p.id >= 10000 || (p.speciesId && p.speciesId !== p.id)) {
          targetName = formatDetailedName(jpName || enName, enName);
        }

        return selectedChars.every(char => 
          targetName.includes(char) || enName.includes(char)
        );
      });
    }

    // Filter by name
    const hiraToKata = (str: string) => {
      return str.replace(/[\u3041-\u3096]/g, (match) => {
        const chr = match.charCodeAt(0) + 0x60;
        return String.fromCharCode(chr);
      });
    };

    const matches = result.filter(p => {
      const jpName = (jpNamesMapping[p.id] || '').toLowerCase();
      const enName = p.name.toLowerCase();
      const searchTerms = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
      
      // Multi-word AND search (matches all terms in either JP or EN name)
      const matchesName = searchTerms.length === 0 || searchTerms.every(term => {
        const kataTerm = hiraToKata(term);
        return enName.includes(term) || jpName.includes(term) || jpName.includes(kataTerm);
      });
      
      return matchesName;
    });

    // Sorting
    const sorted = [...matches].sort((a, b) => {
      switch (currentSort) {
        case 'name':
          const nameA = jpNamesMapping[a.id] || a.name;
          const nameB = jpNamesMapping[b.id] || b.name;
          return nameA.localeCompare(nameB, 'ja');
        case 'hp':
          return (b.baseStats?.['hp'] || 0) - (a.baseStats?.['hp'] || 0);
        case 'attack':
          return (b.baseStats?.['attack'] || 0) - (a.baseStats?.['attack'] || 0);
        case 'defense':
          return (b.baseStats?.['defense'] || 0) - (a.baseStats?.['defense'] || 0);
        case 'special-attack':
          return (b.baseStats?.['special-attack'] || 0) - (a.baseStats?.['special-attack'] || 0);
        case 'special-defense':
          return (b.baseStats?.['special-defense'] || 0) - (a.baseStats?.['special-defense'] || 0);
        case 'speed':
          return (b.baseStats?.['speed'] || 0) - (a.baseStats?.['speed'] || 0);
        case 'height':
          return (b.height || 0) - (a.height || 0);
        case 'weight':
          return (b.weight || 0) - (a.weight || 0);
        case 'id':
        default:
          if (showVariants) {
            const sA = a.speciesId || a.id;
            const sB = b.speciesId || b.id;
            if (sA !== sB) return sA - sB;
            return a.id - b.id;
          }
          return a.id - b.id;
      }
    });

    return sorted;
  }, [allPokemon, searchQuery, jpNamesMapping, selectedTypes, typesPokemonMap, abilityResults, showVariants, selectedChars, currentSort]);

  const handleShowDetail = async (id: number) => {
    setIsDetailLoading(true);
    const detail = await pokemonService.getPokemonDetail(id);
    setSelectedDetail(detail);
    setIsDetailLoading(false);
  };

  return (
    <div className={cn(
      "min-h-screen font-sans selection:bg-red-500 selection:text-white pb-20 transition-colors duration-300",
      isDarkMode ? "bg-neutral-900 text-neutral-100" : "bg-neutral-50 text-neutral-900"
    )}>
      {/* Sidebar / Nav */}
      <nav className={cn(
        "fixed top-0 left-0 right-0 z-40 backdrop-blur-md border-b px-6 py-4 flex items-center gap-4 overflow-x-auto no-scrollbar transition-colors",
        isDarkMode ? "bg-neutral-900/80 border-neutral-800" : "bg-white/80 border-neutral-200"
      )}>
        <button 
          onClick={resetAll}
          className="flex items-center gap-3 shrink-0 group"
          title="リセット"
        >
          <motion.div 
            animate={{ rotate: pokeballRotation }}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            transition={{ 
              rotate: { duration: 0.8, ease: "easeInOut" },
              scale: { type: "spring", stiffness: 400, damping: 10 }
            }}
            className={cn(
              "w-10 h-10 rounded-full flex flex-col items-center justify-center transition-all group-hover:shadow-[0_0_20px_rgba(220,38,38,0.6)] group-active:shadow-[0_0_30px_rgba(220,38,38,0.8)] relative overflow-hidden border-2",
              isDarkMode ? "bg-white border-neutral-900 shadow-[0_0_15px_rgba(220,38,38,0.4)]" : "bg-white border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.2)]"
            )}
          >
            {/* Pokeball Top Half */}
            <div className="absolute top-0 left-0 right-0 h-1/2 bg-red-600 border-b-2 border-neutral-900" />
            {/* Pokeball Center Button */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-white border-2 border-neutral-900 rounded-full z-10 flex items-center justify-center shadow-md">
              <div className="w-1 h-1 bg-neutral-200 rounded-full border border-neutral-400" />
            </div>
          </motion.div>
          <h1 className={cn(
            "text-xl font-black tracking-tight italic font-mono hidden lg:block uppercase transition-colors",
            isDarkMode ? "text-white" : "text-neutral-900"
          )}>PokéSearch</h1>
        </button>

        <div className="flex-1 min-w-[200px] max-w-2xl relative group">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
          <input
            type="text"
            placeholder="ポケモン名で検索..."
            className={cn(
              "w-full border py-2.5 pl-10 pr-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/50 transition-all text-sm",
              isDarkMode 
                ? "bg-neutral-800 border-neutral-700 text-white placeholder:text-neutral-500" 
                : "bg-neutral-100 border-neutral-200 text-neutral-900 placeholder:text-neutral-400"
            )}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button 
            onClick={() => setIsDarkMode(!isDarkMode)}
            title={isDarkMode ? "ライトモードに切り替え" : "ダークモードに切り替え"}
            className={cn(
              "p-2.5 rounded-xl border transition-all hover:scale-105 active:scale-95",
              isDarkMode 
                ? "bg-neutral-800 border-neutral-700 text-yellow-400 hover:bg-neutral-700" 
                : "bg-neutral-100 border-neutral-200 text-neutral-600 hover:bg-neutral-200"
            )}
          >
            {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button 
            onClick={() => setShowVariants(!showVariants)}
            title={showVariants ? "通常フォームのみ表示" : "姿違い（メガ・リージョン等）を含めて表示"}
            className={cn(
              "p-2.5 rounded-xl border transition-all hover:scale-105 active:scale-95 flex items-center justify-center",
              showVariants
                ? "bg-indigo-600 border-indigo-400 text-white shadow-[0_0_15px_rgba(79,70,229,0.4)]"
                : isDarkMode 
                  ? "bg-neutral-800 border-neutral-700 text-neutral-400 hover:bg-neutral-700" 
                  : "bg-neutral-100 border-neutral-200 text-neutral-500 hover:bg-neutral-200"
            )}
          >
            <img 
              src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png" 
              alt="Pikachu Silhouette" 
              className={cn(
                "w-6 h-6 object-contain transition-all",
                showVariants 
                  ? "brightness-100 contrast-125" 
                  : isDarkMode ? "brightness-0 invert opacity-40" : "brightness-0 opacity-40"
              )}
              referrerPolicy="no-referrer"
            />
          </button>

          <button 
            onClick={() => {
              setIsSortOpen(!isSortOpen);
              setIsFilterOpen(false);
              setIsAbilityFilterOpen(false);
              setIsGoJuOnOpen(false);
            }}
            className={cn(
              "flex items-center gap-2 px-3 py-2.5 rounded-xl transition-all text-sm font-medium border",
              currentSort !== 'id' || isSortOpen
                ? "bg-amber-500 border-amber-400 text-white shadow-[0_0_15px_rgba(245,158,11,0.3)]" 
                : isDarkMode 
                  ? "bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700" 
                  : "bg-neutral-100 border-neutral-200 text-neutral-600 hover:bg-neutral-200"
            )}
          >
            <ArrowUpDown className="w-4 h-4" />
            <span className="hidden sm:inline">
              {SORT_OPTIONS.find(o => o.value === currentSort)?.label || '並べかえ'}
            </span>
          </button>

          <button 
            onClick={() => {
              setIsFilterOpen(!isFilterOpen);
              setIsAbilityFilterOpen(false);
              setIsGoJuOnOpen(false);
            }}
            className={cn(
              "flex items-center gap-2 px-3 py-2.5 rounded-xl transition-all text-sm font-medium border",
              selectedTypes.length > 0 || isFilterOpen 
                ? "bg-red-500 border-red-400 text-white shadow-[0_0_15px_rgba(239,68,68,0.3)]" 
                : isDarkMode 
                  ? "bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700" 
                  : "bg-neutral-100 border-neutral-200 text-neutral-600 hover:bg-neutral-200"
            )}
          >
            <Filter className="w-4 h-4" />
            <span className="hidden sm:inline">
              タイプ
            </span>
          </button>

          <button 
            onClick={() => {
              setIsAbilityFilterOpen(!isAbilityFilterOpen);
              setIsFilterOpen(false);
              setIsGoJuOnOpen(false);
            }}
            className={cn(
              "flex items-center gap-2 px-3 py-2.5 rounded-xl transition-all text-sm font-medium border",
              abilityResults !== null || isAbilityFilterOpen 
                ? "bg-amber-500 border-amber-400 text-white shadow-[0_0_15px_rgba(245,158,11,0.3)]" 
                : isDarkMode 
                  ? "bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700" 
                  : "bg-neutral-100 border-neutral-200 text-neutral-600 hover:bg-neutral-200"
            )}
          >
            <Zap className="w-4 h-4" />
            <span className="hidden sm:inline">
              特性
            </span>
          </button>

          <button 
            onClick={() => {
              setIsGoJuOnOpen(!isGoJuOnOpen);
              setIsFilterOpen(false);
              setIsAbilityFilterOpen(false);
            }}
            className={cn(
              "flex items-center gap-2 px-3 py-2.5 rounded-xl transition-all text-sm font-medium border",
              selectedChars.length > 0 || isGoJuOnOpen
                ? "bg-emerald-500 border-emerald-400 text-white shadow-[0_0_15px_rgba(16,185,129,0.3)]" 
                : isDarkMode 
                  ? "bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700" 
                  : "bg-neutral-100 border-neutral-200 text-neutral-600 hover:bg-neutral-200"
            )}
          >
            <SearchCode className="w-4 h-4" />
            <span className="hidden sm:inline">
              50音
            </span>
          </button>
        </div>
      </nav>

      {/* Type Filter Overlay */}
      <AnimatePresence>
        {isFilterOpen && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className={cn(
              "fixed top-20 left-0 right-0 z-30 backdrop-blur-xl border-b overflow-hidden shadow-2xl transition-colors",
              isDarkMode ? "bg-neutral-900/95 border-neutral-800" : "bg-white/95 border-neutral-200"
            )}
          >
            <div className="max-w-7xl mx-auto px-6 py-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className={cn(
                  "text-xs font-bold uppercase tracking-[0.2em]",
                  isDarkMode ? "text-neutral-500" : "text-neutral-400"
                )}>タイプを選択</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {availableTypes.map(type => (
                  <button
                    key={type.name}
                    onClick={() => handleTypeToggle(type.name)}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs font-bold transition-all border shrink-0",
                      selectedTypes.includes(type.name)
                        ? `${TYPE_COLORS[type.name]} border-white/20 text-white scale-105 shadow-lg`
                        : isDarkMode 
                          ? "bg-neutral-800 border-neutral-700 text-neutral-400 hover:border-neutral-500" 
                          : "bg-neutral-100 border-neutral-200 text-neutral-500 hover:border-neutral-400"
                    )}
                  >
                    {TYPE_JP[type.name] || type.name}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ability Filter Overlay */}
      <AnimatePresence>
        {isAbilityFilterOpen && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className={cn(
              "fixed top-20 left-0 right-0 z-30 backdrop-blur-xl border-b overflow-hidden shadow-2xl transition-colors",
              isDarkMode ? "bg-neutral-900/95 border-neutral-800" : "bg-white/95 border-neutral-200"
            )}
          >
            <div className="max-w-7xl mx-auto px-6 py-6">
              <h3 className={cn(
                "text-xs font-bold uppercase tracking-[0.2em]",
                isDarkMode ? "text-neutral-500" : "text-neutral-400"
              )}>特性で絞り込み</h3>
              <form onSubmit={handleAbilitySearch} className="relative max-w-sm mb-4">
                <Zap className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                <input
                  type="text"
                  placeholder="特性名で絞り込み... (例: いかく)"
                  className={cn(
                    "w-full border py-2.5 pl-10 pr-10 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/50 transition-all text-xs",
                    isDarkMode 
                      ? "bg-neutral-800 border-neutral-700 text-white" 
                      : "bg-neutral-100 border-neutral-200 text-neutral-900"
                  )}
                  value={abilitySearch}
                  onChange={(e) => setAbilitySearch(e.target.value)}
                />
                <button 
                  type="submit"
                  disabled={isAbilitySearching}
                  className={cn(
                    "absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg transition-colors disabled:opacity-50",
                    isDarkMode ? "bg-neutral-700 text-neutral-300 hover:bg-neutral-600" : "bg-neutral-200 text-neutral-600 hover:bg-neutral-300"
                  )}
                  aria-label="検索"
                >
                  {isAbilitySearching ? <Loader2 className="w-3.5 h-3.5 animate-spin text-red-500" /> : <Search className="w-3.5 h-3.5" />}
                </button>
              </form>

              <div className="flex flex-wrap gap-2 mb-4">
                {['いかく', 'かたやぶり', 'ふゆう', 'いたずらごころ', 'へんげんじざい'].map(name => (
                  <button
                    key={name}
                    onClick={() => {
                      setAbilitySearch(name);
                      handleAbilitySearch(undefined, name);
                    }}
                    className={cn(
                      "px-2.5 py-1 rounded-full text-[10px] font-bold border transition-all",
                      abilitySearch === name 
                        ? "bg-red-500/20 border-red-500/50 text-red-400" 
                        : isDarkMode 
                          ? "bg-neutral-800 border-neutral-700 text-neutral-500 hover:border-neutral-500" 
                          : "bg-neutral-100 border-neutral-200 text-neutral-400 hover:border-neutral-300"
                    )}
                  >
                    {name}
                  </button>
                ))}
              </div>

              {abilityResults !== null && (
                <div className="flex items-center gap-3">
                  <span className={cn(
                    "text-[10px] font-mono",
                    isDarkMode ? "text-neutral-500" : "text-neutral-400"
                  )}>
                    {abilityResults.length} 匹が見つかりました
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sort Overlay */}
      <AnimatePresence>
        {isSortOpen && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className={cn(
              "fixed top-20 left-0 right-0 z-30 backdrop-blur-xl border-b overflow-hidden shadow-2xl transition-colors",
              isDarkMode ? "bg-neutral-900/95 border-neutral-800" : "bg-white/95 border-neutral-200"
            )}
          >
            <div className="max-w-7xl mx-auto px-6 py-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className={cn(
                  "text-xs font-bold uppercase tracking-[0.2em]",
                  isDarkMode ? "text-neutral-500" : "text-neutral-400"
                )}>並べかえ</h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {SORT_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => {
                      setCurrentSort(option.value);
                      setIsSortOpen(false);
                    }}
                    className={cn(
                      "flex flex-col items-center gap-1.5 py-3 px-4 rounded-xl border transition-all text-xs font-bold",
                      currentSort === option.value
                        ? `${isDarkMode ? "bg-amber-500 border-amber-400 text-white" : "bg-amber-500 border-amber-400 text-white"} shadow-lg scale-105 z-10`
                        : isDarkMode 
                          ? "bg-neutral-800/50 border-neutral-700 text-neutral-400 hover:border-neutral-500" 
                          : "bg-neutral-50 border-neutral-200 text-neutral-500 hover:border-neutral-300"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* GoJuOn Filter Overlay */}
      <AnimatePresence>
        {isGoJuOnOpen && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className={cn(
              "fixed top-20 left-0 right-0 z-30 backdrop-blur-xl border-b overflow-hidden shadow-2xl transition-colors",
              isDarkMode ? "bg-neutral-900/95 border-neutral-800" : "bg-white/95 border-neutral-200"
            )}
          >
            <div className="max-w-7xl mx-auto px-6 py-6 overflow-y-auto max-h-[70vh]">
              <div className="flex items-center justify-between mb-4">
                <h3 className={cn(
                  "text-xs font-bold uppercase tracking-[0.2em]",
                  isDarkMode ? "text-neutral-500" : "text-neutral-400"
                )}>50音で絞り込み (複数選択可)</h3>
                {selectedChars.length > 0 && (
                  <button 
                    onClick={() => setSelectedChars([])}
                    className="text-[10px] uppercase tracking-widest text-red-500 font-bold hover:underline"
                  >
                    選択解除
                  </button>
                )}
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
                <div className="md:col-span-3 space-y-4">
                  <h4 className="text-[10px] font-bold text-neutral-500 tracking-wider">清音</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'ア','イ','ウ','エ','オ',
                      'カ','キ','ク','ケ','コ',
                      'サ','シ','ス','セ','ソ',
                      'タ','チ','ツ','テ','ト',
                      'ナ','ニ','ヌ','ネ','ノ',
                      'ハ','ヒ','フ','ヘ','ホ',
                      'マ','ミ','ム','メ','モ',
                      'ヤ','ユ','ヨ',
                      'ラ','リ','ル','レ','ロ',
                      'ワ','ヲ','ン'
                    ].map(char => (
                      <button
                        key={char}
                        onClick={() => {
                          setSelectedChars(prev => 
                            prev.includes(char) 
                              ? prev.filter(c => c !== char) 
                              : [...prev, char]
                          );
                        }}
                        className={cn(
                          "w-10 h-10 sm:w-11 sm:h-11 rounded-lg flex items-center justify-center text-sm font-bold transition-all border",
                          selectedChars.includes(char)
                            ? `${isDarkMode ? "bg-emerald-500/20 border-emerald-500 text-emerald-400" : "bg-emerald-500 border-emerald-400 text-white"} shadow-lg scale-110 z-10`
                            : isDarkMode 
                              ? "bg-neutral-800 border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:bg-neutral-700" 
                              : "bg-neutral-50 border-neutral-200 text-neutral-500 hover:border-neutral-300 hover:bg-neutral-100"
                        )}
                      >
                        {char}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="md:col-span-2 space-y-6">
                  <div className="space-y-4">
                    <h4 className="text-[10px] font-bold text-neutral-500 tracking-wider">濁音・半濁音</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'ガ','ギ','グ','ゲ','ゴ',
                        'ザ','ジ','ズ','ゼ','ゾ',
                        'ダ','ヂ','ヅ','デ','ド',
                        'バ','ビ','ブ','ベ','ボ',
                        'パ','ピ','プ','ペ','ポ'
                      ].map(char => (
                        <button
                          key={char}
                          onClick={() => {
                            setSelectedChars(prev => 
                              prev.includes(char) 
                                ? prev.filter(c => c !== char) 
                                : [...prev, char]
                            );
                          }}
                          className={cn(
                            "w-10 h-10 sm:w-11 sm:h-11 rounded-lg flex items-center justify-center text-sm font-bold transition-all border",
                            selectedChars.includes(char)
                              ? `${isDarkMode ? "bg-emerald-500/20 border-emerald-500 text-emerald-400" : "bg-emerald-500 border-emerald-400 text-white"} shadow-lg scale-110 z-10`
                              : isDarkMode 
                                ? "bg-neutral-800 border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:bg-neutral-700" 
                                : "bg-neutral-50 border-neutral-200 text-neutral-500 hover:border-neutral-300 hover:bg-neutral-100"
                          )}
                        >
                          {char}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h4 className="text-[10px] font-bold text-neutral-500 tracking-wider">特殊・小文字</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {['ァ','ィ','ゥ','ェ','ォ','ッ','ャ','ュ','ョ','ー'].map(char => (
                        <button
                          key={char}
                          onClick={() => {
                            setSelectedChars(prev => 
                              prev.includes(char) 
                                ? prev.filter(c => c !== char) 
                                : [...prev, char]
                            );
                          }}
                          className={cn(
                            "w-10 h-10 sm:w-11 sm:h-11 rounded-lg flex items-center justify-center text-sm font-bold transition-all border",
                            selectedChars.includes(char)
                              ? `${isDarkMode ? "bg-emerald-500/20 border-emerald-500 text-emerald-400" : "bg-emerald-500 border-emerald-400 text-white"} shadow-lg scale-110 z-10`
                              : isDarkMode 
                                ? "bg-neutral-800 border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:bg-neutral-700" 
                                : "bg-neutral-50 border-neutral-200 text-neutral-500 hover:border-neutral-300 hover:bg-neutral-100"
                          )}
                        >
                          {char}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {selectedChars.length > 0 && (
                <div className="mt-6 pt-4 border-t border-dashed border-neutral-700/50 flex flex-wrap gap-2 items-center">
                  <span className="text-[10px] text-neutral-500 uppercase font-bold tracking-widest mr-2">選択中:</span>
                  {selectedChars.map(char => (
                    <span key={char} className="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs font-bold">
                      {char}
                    </span>
                  ))}
                  <span className="ml-auto text-[10px] font-mono text-neutral-500">
                    {filteredPokemon.length} 匹のポケモンが該当
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="pt-24 px-4 sm:px-6 pb-12 max-w-7xl mx-auto">
        {isLoading || isAbilitySearching ? (
          <div className="h-[60vh] flex flex-col items-center justify-center gap-4 text-neutral-400">
            <Loader2 className="w-10 h-10 animate-spin text-red-500" />
            <p className="animate-pulse font-bold tracking-widest text-xs uppercase">
              {isAbilitySearching ? '特性データを検索中...' : 'ポケモンデータを取得中...'}
            </p>
          </div>
        ) : (
          <div className="space-y-12">
            {/* Grid density optimized for mobile (4 columns on smallest screens) */}
            <div className="grid grid-cols-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-1.5 sm:gap-4">
              <AnimatePresence mode="popLayout">
                {filteredPokemon.slice(0, displayLimit).map((p) => (
                  <PokemonCard 
                    key={p.id} 
                    pokemon={p} 
                    jpName={jpNamesMapping[p.id]} 
                    jpSpeciesName={p.speciesId ? jpNamesMapping[p.speciesId] : undefined}
                    currentSort={currentSort}
                    isDarkMode={isDarkMode}
                    onClick={() => handleShowDetail(p.id)}
                  />
                ))}
              </AnimatePresence>
              
              {filteredPokemon.length === 0 && (
                <div className={cn(
                  "col-span-full py-20 text-center",
                  isDarkMode ? "text-neutral-500" : "text-neutral-400"
                )}>
                  <SearchCode className="w-12 h-12 mx-auto mb-4 opacity-20" />
                  <p className="text-sm font-bold opacity-50 mb-2">該当するポケモンが見つかりませんでした</p>
                  <p className="text-[10px] uppercase tracking-widest opacity-30">
                    現在のフィルタ: 
                    {searchQuery && ` [名前: ${searchQuery}]`}
                    {selectedTypes.length > 0 && ` [タイプ: ${selectedTypes.join(',')}]`}
                    {abilityResults !== null && ` [特性: ${abilitySearch}]`}
                    {selectedChars.length > 0 && ` [50音: ${selectedChars.join('')}]`}
                  </p>
                </div>
              )}
            </div>

            {filteredPokemon.length > displayLimit && (
              <div className="flex flex-col sm:flex-row justify-center items-center gap-4 pb-8 pt-4">
                <button 
                  onClick={() => setDisplayLimit(prev => prev + 60)}
                  className="w-full sm:w-auto px-10 py-4 bg-red-600 hover:bg-red-500 text-white rounded-full flex items-center justify-center gap-2 transition-all group shadow-[0_8px_30px_rgba(220,38,38,0.4)] active:scale-95"
                >
                  <span className="text-sm font-black uppercase tracking-widest">さらに表示する</span>
                  <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
                <button 
                  onClick={() => setDisplayLimit(filteredPokemon.length)}
                  className={cn(
                    "w-full sm:w-auto px-10 py-4 border-2 rounded-full flex items-center justify-center gap-2 transition-all active:scale-95",
                    isDarkMode 
                      ? "bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700 hover:border-neutral-600 shadow-[0_8px_30px_rgba(0,0,0,0.3)]" 
                      : "bg-white border-neutral-200 text-neutral-600 hover:bg-neutral-50 hover:border-neutral-300 shadow-[0_8px_20px_rgba(0,0,0,0.05)]"
                  )}
                >
                  <Layers className="w-4 h-4" />
                  <span className="text-sm font-black uppercase tracking-widest">すべて表示する</span>
                </button>
              </div>
            )}
            
            <div className="text-center text-neutral-600 text-[10px] uppercase tracking-widest font-mono border-t border-neutral-800/50 pt-8 mt-12">
              全 {filteredPokemon.length} 匹中 {Math.min(displayLimit, filteredPokemon.length)} 匹を表示中
            </div>
          </div>
        )}
      </main>

      {/* Detail Modal */}
      <AnimatePresence>
        {selectedDetail && (
          <PokemonModal 
            detail={selectedDetail} 
            highlightAbility={abilitySearch}
            isDarkMode={isDarkMode}
            onClose={() => setSelectedDetail(null)} 
          />
        )}
      </AnimatePresence>
      
      {isDetailLoading && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center">
          <motion.div 
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="flex flex-col items-center gap-4"
          >
            <Loader2 className={cn("w-12 h-12 animate-spin", isDarkMode ? "text-red-500" : "text-red-600")} />
          </motion.div>
        </div>
      )}
    </div>
  );
}

interface PokemonCardProps {
  key?: React.Key;
  pokemon: PokemonSummary;
  jpName?: string;
  jpSpeciesName?: string;
  currentSort: SortOption;
  isDarkMode: boolean;
  onClick: () => void;
}

const VARIANT_JP: Record<string, string> = {
  'mega': 'メガ',
  'mega-x': 'メガシンカ (X)',
  'mega-y': 'メガシンカ (Y)',
  'alola': 'アローラのすがた',
  'galar': 'ガラルのすがた',
  'hisui': 'ヒスイのすがた',
  'paldea': 'パルデアのすがた',
  'gmax': 'キョダイマックス',
  'primal': 'ゲンシカイキ',
  'origin': 'オリジンフォルム',
  'therian': 'れいじゅうフォルム',
  'incarnate': 'けしんフォルム',
  'sunny': 'たいようのすがた',
  'rainy': 'あまみずのすがた',
  'snowy': 'ゆきぐものすがた',
  'attack': 'アタックフォルム',
  'defense': 'ディフェンスフォルム',
  'speed': 'スピードフォルム',
  'east': 'ひがしのうみ',
  'west': 'にしのうみ',
  'wash': 'ウォッシュ',
  'mow': 'カット',
  'frost': 'フロスト',
  'heat': 'ヒート',
  'fan': 'スピン',
  'zen': 'ダルマモード',
  'resolute': 'かくごのすがた',
  'pirouette': 'ステップフォルム',
  'aria': 'ボイスフォルム',
  'ash': 'サトシゲッコウガ',
  '10': '10%フォルム',
  '50': '50%フォルム',
  'complete': 'パーフェクトフォルム',
  'midnight': 'まよなかのすがた',
  'dusk': 'たそがれのすがた',
  'school': 'ぎょぐんのすがた',
  'meteor': 'りゅうせいのすがた',
  'core': 'コア',
  'totem': 'ぬしポケモン',
};

function formatDetailedName(baseName: string, enFullName: string): string {
  const parts = enFullName.split('-');
  if (parts.length <= 1) return baseName;
  
  const suffix = parts.slice(1).join('-');
  
  // Prefix cases (Mega, G-Max, Primal)
  if (suffix === 'mega') return `メガ${baseName}`;
  if (suffix === 'mega-x') return `メガ${baseName}X`;
  if (suffix === 'mega-y') return `メガ${baseName}Y`;
  if (suffix === 'gmax') return `キョダイマックス${baseName}`;
  if (suffix === 'primal') return `ゲンシ${baseName}`;
  
  // Regional Suffixes
  if (suffix === 'alola') return `${baseName} (アローラのすがた)`;
  if (suffix === 'galar') return `${baseName} (ガラルのすがた)`;
  if (suffix === 'hisui') return `${baseName} (ヒスイのすがた)`;
  if (suffix === 'paldea') return `${baseName} (パルデアのすがた)`;

  // Form Suffixes
  if (suffix === 'origin') return `${baseName} (オリジンフォルム)`;
  if (suffix === 'therian') return `${baseName} (れいじゅうフォルム)`;
  if (suffix === 'incarnate') return `${baseName} (けしんフォルム)`;
  
  // Special full replacements or custom logic
  if (suffix === 'ash' && enFullName.startsWith('greninja')) return 'サトシゲッコウガ';
  
  const suffixJP = VARIANT_JP[suffix] || VARIANT_JP[parts[1]];
  if (suffixJP) {
    return `${baseName} (${suffixJP})`;
  }
  
  return `${baseName} (${suffix})`;
}

function PokemonCard({ pokemon, jpName, jpSpeciesName, currentSort, isDarkMode, onClick }: PokemonCardProps) {
  const displayJPName = useMemo(() => {
    const isVariant = pokemon.id >= 10000 || (pokemon.speciesId && pokemon.speciesId !== pokemon.id);
    
    if (isVariant) {
      const base = jpSpeciesName || jpName || pokemon.name;
      return formatDetailedName(base, pokemon.name);
    }
    
    return jpName || pokemon.name;
  }, [jpName, jpSpeciesName, pokemon]);

  const sortValue = useMemo(() => {
    if (currentSort === 'id' || currentSort === 'name') return null;
    if (currentSort === 'height') return `${(pokemon.height || 0) / 10}m`;
    if (currentSort === 'weight') return `${(pokemon.weight || 0) / 10}kg`;
    const statKey = currentSort;
    return `${STAT_JP[statKey] || statKey}: ${pokemon.baseStats?.[statKey] || 0}`;
  }, [currentSort, pokemon]);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      whileHover={{ y: -2, transition: { duration: 0.1 } }}
      onClick={onClick}
      className={cn(
        "group relative border rounded-lg sm:rounded-2xl p-1.5 sm:p-4 cursor-pointer overflow-hidden transition-all active:scale-95",
        isDarkMode 
          ? "bg-neutral-800/40 border-neutral-800/50 hover:bg-neutral-800 hover:border-neutral-600" 
          : "bg-white border-neutral-200 hover:border-neutral-300 hover:shadow-xl"
      )}
    >
      <div className={cn(
        "absolute top-0 right-0 p-1 sm:p-3 font-mono font-bold text-xl sm:text-4xl italic pointer-events-none transition-opacity",
        isDarkMode ? "opacity-30 group-hover:opacity-40" : "opacity-3 group-hover:opacity-5 text-neutral-900"
      )}>
        #{String(pokemon.id >= 10000 ? pokemon.speciesId : pokemon.id).padStart(3, '0')}
      </div>
      
      <div className="relative aspect-square mb-1.5 sm:mb-3 flex items-center justify-center">
        <div className={cn(
          "absolute inset-0 rounded-full blur-xl opacity-20 transition-opacity",
          isDarkMode ? "bg-white/5" : "bg-neutral-400/20"
        )} />
        <img 
          src={pokemon.sprite} 
          alt={pokemon.name}
          className="w-12 h-12 sm:w-24 sm:h-24 relative z-10 group-hover:scale-110 transition-transform duration-300 drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)] sm:drop-shadow-[0_8px_16px_rgba(0,0,0,0.5)]"
          loading="lazy"
        />
      </div>

      <div className="relative z-10 text-center sm:text-left">
        <h3 className={cn(
          "text-[8px] sm:text-sm font-bold truncate leading-tight mb-0.5 sm:mb-1",
          isDarkMode ? "text-neutral-100" : "text-neutral-900"
        )}>{displayJPName || pokemon.name}</h3>
        
        {sortValue && (
          <div className={cn(
            "mb-1 px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 text-[6px] sm:text-[9px] font-bold uppercase tracking-wider inline-block",
            !isDarkMode && "bg-amber-500 text-white"
          )}>
            {sortValue}
          </div>
        )}

        <div className="flex flex-wrap justify-center sm:justify-start gap-1">
          {pokemon.types?.map(t => (
            <div key={t} className={cn("w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full", TYPE_COLORS[t] || 'bg-neutral-500')} title={TYPE_JP[t]} />
          ))}
          <p className={cn(
            "hidden sm:inline text-[8px] sm:text-[10px] font-mono uppercase tracking-widest truncate",
            isDarkMode ? "text-neutral-600" : "text-neutral-400"
          )}>{pokemon.name}</p>
        </div>
      </div>
    </motion.div>
  );
}

function PokemonModal({ detail, highlightAbility, isDarkMode, onClose }: { detail: PokemonDetail, highlightAbility?: string, isDarkMode: boolean, onClose: () => void }) {
  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <motion.div 
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 20 }}
        className={cn(
          "w-full max-w-4xl max-h-[90vh] rounded-3xl overflow-hidden relative shadow-2xl flex flex-col md:flex-row border transition-colors",
          isDarkMode ? "bg-neutral-900 border-neutral-800" : "bg-white border-neutral-200"
        )}
        onClick={e => e.stopPropagation()}
      >
        <button 
          onClick={onClose}
          className={cn(
            "absolute top-6 right-6 z-20 w-10 h-10 rounded-full flex items-center justify-center transition-colors",
            isDarkMode ? "bg-neutral-800 hover:bg-neutral-700 text-white" : "bg-neutral-100 hover:bg-neutral-200 text-neutral-900"
          )}
        >
          <X className="w-5 h-5" />
        </button>

        {/* Left Side: Artwork & Summary */}
        <div className={cn(
          "w-full md:w-2/5 p-8 flex flex-col items-center border-b md:border-b-0 md:border-r overflow-y-auto transition-colors",
          isDarkMode ? "border-neutral-800 bg-gradient-to-b from-neutral-800/20 to-transparent" : "border-neutral-100 bg-neutral-50/50"
        )}>
          <div className="font-mono text-neutral-500 text-sm mb-2 opacity-50">#{String(detail.id).padStart(3, '0')}</div>
          <h2 className={cn(
            "text-3xl font-black mb-1 text-center",
            isDarkMode ? "text-white" : "text-neutral-900"
          )}>{detail.japaneseName}</h2>
          <div className="text-neutral-500 font-mono uppercase tracking-widest text-xs mb-6 text-center">{detail.name}</div>
          
          <div className="relative w-full aspect-square max-w-[240px] mb-8">
            <div className={cn(
              "absolute inset-0 rounded-full blur-3xl opacity-20",
              isDarkMode ? "bg-white/5" : "bg-red-500/10"
            )} />
            <img 
              src={detail.sprite} 
              alt={detail.name} 
              className="w-full h-full relative z-10 drop-shadow-[0_20px_40px_rgba(0,0,0,0.4)]" 
            />
          </div>

          <div className="flex flex-wrap justify-center gap-2 mb-8">
            {detail.types.map(t => (
              <span key={t} className={cn("px-4 py-1 rounded-full text-xs font-bold uppercase tracking-wider text-white shadow-sm", TYPE_COLORS[t] || 'bg-neutral-500')}>
                {TYPE_JP[t] || t}
              </span>
            ))}
          </div>

          <p className={cn(
            "text-sm leading-relaxed text-center px-4 p-4 rounded-2xl italic transition-colors",
            isDarkMode ? "text-neutral-300 bg-neutral-800/50" : "text-neutral-600 bg-white shadow-inner border border-neutral-100"
          )}>
            {detail.flavorText.replace(/\n|\f/g, '')}
          </p>
        </div>

        {/* Right Side: Data */}
        <div className="w-full md:w-3/5 p-8 overflow-y-auto scrollbar-hide">
          <div className="space-y-8">
            {/* Base Stats */}
            <section>
              <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-red-500 mb-4 font-mono">
                <Layers className="w-3 h-3" />
                種族値
              </h4>
              <div className="space-y-3">
                {detail.stats.map(s => (
                  <div key={s.name} className="flex items-center gap-4">
                    <span className={cn(
                      "w-24 text-[10px] font-bold",
                      isDarkMode ? "text-neutral-400" : "text-neutral-500"
                    )}>
                      {STAT_JP[s.name] || s.name}
                    </span>
                    <div className={cn(
                      "flex-1 h-2 rounded-full overflow-hidden",
                      isDarkMode ? "bg-neutral-800" : "bg-neutral-100"
                    )}>
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, (s.value / 200) * 100)}%` }}
                        transition={{ delay: 0.2, duration: 1 }}
                        className={cn("h-full rounded-full shadow-[0_0_8px_rgba(0,0,0,0.2)]", STAT_COLORS[s.name] || 'bg-neutral-400')}
                      />
                    </div>
                    <span className={cn(
                      "w-10 text-right font-mono text-xs font-bold",
                      isDarkMode ? "text-neutral-200" : "text-neutral-900"
                    )}>{s.value}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Profile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
              <section>
                <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-blue-400 mb-4 font-mono">
                  <Info className="w-3 h-3" />
                  基本情報
                </h4>
                <div className="space-y-2 text-sm">
                  <div className={cn("flex justify-between border-b pb-2", isDarkMode ? "border-neutral-800" : "border-neutral-100")}>
                    <span className="text-neutral-500 uppercase text-[10px] font-bold">分類</span>
                    <span className={cn("font-medium", isDarkMode ? "text-white" : "text-neutral-900")}>{detail.genus || '不明'}</span>
                  </div>
                  <div className={cn("flex justify-between border-b pb-2", isDarkMode ? "border-neutral-800" : "border-neutral-100")}>
                    <span className="text-neutral-500 uppercase text-[10px] font-bold">高さ</span>
                    <span className={cn("font-medium", isDarkMode ? "text-neutral-200" : "text-neutral-900")}>{detail.height / 10} m</span>
                  </div>
                  <div className={cn("flex justify-between border-b pb-2", isDarkMode ? "border-neutral-800" : "border-neutral-100")}>
                    <span className="text-neutral-500 uppercase text-[10px] font-bold">重さ</span>
                    <span className={cn("font-medium", isDarkMode ? "text-neutral-200" : "text-neutral-900")}>{detail.weight / 10} kg</span>
                  </div>
                </div>
              </section>

              <section>
                <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-500 mb-4 font-mono">
                  <Zap className="w-3 h-3" />
                  特性
                </h4>
                <div className="flex flex-wrap gap-2">
                  {detail.abilities.map(a => {
                    const isMatch = highlightAbility && (a.toLowerCase().includes(highlightAbility.toLowerCase()) || highlightAbility.toLowerCase().includes(a.toLowerCase()));
                    return (
                      <span 
                        key={a} 
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-xs border font-bold shadow-sm transition-all",
                          isMatch 
                            ? "border-amber-500 text-amber-500 bg-amber-500/10 shadow-[0_0_15px_rgba(245,158,11,0.2)] scale-105" 
                            : isDarkMode 
                              ? "bg-neutral-800 border-white/5 text-neutral-200 shadow-sm" 
                              : "bg-white border-neutral-200 text-neutral-700 shadow-sm"
                        )}
                      >
                        {a}
                      </span>
                    );
                  })}
                </div>
              </section>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
              <section>
                <h4 className={cn(
                  "flex items-center gap-2 text-xs font-bold uppercase tracking-widest mb-4 font-mono",
                  isDarkMode ? "text-emerald-500" : "text-emerald-600"
                )}>
                  <MapPin className="w-3 h-3" />
                  出現場所
                </h4>
                <div className="space-y-2">
                  {detail.locations.length > 0 ? (
                    detail.locations.map(l => (
                      <div key={l} className={cn(
                        "flex items-center gap-2 text-[10px] p-2 rounded-lg border uppercase font-medium",
                        isDarkMode ? "text-neutral-400 bg-neutral-800/20 border-white/5" : "text-neutral-600 bg-neutral-100/50 border-neutral-100"
                      )}>
                        <MapPin className="w-2.5 h-2.5 opacity-50 text-emerald-500" />
                        {l}
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-neutral-500 italic py-2 px-1">野生では出現しません</div>
                  )}
                </div>
              </section>

              <section>
                <h4 className={cn(
                  "flex items-center gap-2 text-xs font-bold uppercase tracking-widest mb-4 font-mono",
                  isDarkMode ? "text-indigo-400" : "text-indigo-600"
                )}>
                  <ChevronRight className="w-3 h-3" />
                  わざ
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {detail.moves.map(m => (
                    <span key={m} className={cn(
                      "px-2 py-1 rounded text-[10px] border font-medium",
                      isDarkMode ? "bg-neutral-800/50 text-neutral-400 border-white/5" : "bg-neutral-100/50 text-neutral-500 border-neutral-200"
                    )}>
                      {m}
                    </span>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

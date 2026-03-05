import { useState, useCallback } from 'react';

export interface TypeaheadSuggestion {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
}

interface UseHandleTypeaheadReturn {
  suggestions: TypeaheadSuggestion[];
  showSuggestions: boolean;
  selectedIndex: number;
  setSelectedIndex: (index: number) => void;
  handleInputChange: (value: string) => void;
  handleKeyDown: (e: React.KeyboardEvent) => TypeaheadSuggestion | null;
  selectSuggestion: (suggestion: TypeaheadSuggestion) => void;
  clearSuggestions: () => void;
  onFocus: () => void;
}

/**
 * Reusable handle typeahead hook.
 * Stubbed for now — Mastodon account search will be added in Phase 4.
 */
export function useHandleTypeahead(_inputValue: string): UseHandleTypeaheadReturn {
  const [suggestions] = useState<TypeaheadSuggestion[]>([]);
  const [showSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const handleInputChange = useCallback((_value: string) => {}, []);

  const selectSuggestion = useCallback((_suggestion: TypeaheadSuggestion) => {}, []);

  const clearSuggestions = useCallback(() => {}, []);

  const onFocus = useCallback(() => {}, []);

  const handleKeyDown = useCallback((_e: React.KeyboardEvent): TypeaheadSuggestion | null => {
    return null;
  }, []);

  return {
    suggestions,
    showSuggestions,
    selectedIndex,
    setSelectedIndex,
    handleInputChange,
    handleKeyDown,
    selectSuggestion,
    clearSuggestions,
    onFocus,
  };
}

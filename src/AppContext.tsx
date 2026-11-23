import { createContext, useContext } from 'react';
import type { AppMode } from './types';

export const AppModeContext = createContext<AppMode>('demo');
export const useAppMode = (): AppMode => useContext(AppModeContext);

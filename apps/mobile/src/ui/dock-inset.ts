import { createContext, useContext } from 'react';

/** Height of the floating dock and search pill that tab screens scroll under (0 outside the tabs). */
export const DockInsetContext = createContext(0);

export const useDockInset = (): number => useContext(DockInsetContext);

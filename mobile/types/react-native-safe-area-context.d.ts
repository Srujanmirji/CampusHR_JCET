/**
 * Ambient declarations for `react-native-safe-area-context` (`5.10.1`).
 * The installed package ships `lib/typescript/src/index.d.ts` with missing
 * sibling `.d.ts` files (`SafeAreaContext.d.ts`, `SafeAreaView.d.ts`, `SafeArea.types.d.ts`).
 * This version-controlled declaration restores accurate public types without
 * altering `node_modules` or suppressing compiler checks.
 */
declare module 'react-native-safe-area-context' {
  import type * as React from 'react';
  import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

  export type Edge = 'top' | 'right' | 'bottom' | 'left';
  export type EdgeMode = 'off' | 'additive' | 'maximum';
  export type EdgeRecord = Partial<Record<Edge, EdgeMode>>;
  export type Edges = readonly Edge[] | EdgeRecord;

  export interface EdgeInsets {
    top: number;
    right: number;
    bottom: number;
    left: number;
  }

  export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
  }

  export interface Metrics {
    insets: EdgeInsets;
    frame: Rect;
  }

  export interface SafeAreaProviderProps extends ViewProps {
    children?: React.ReactNode;
    initialMetrics?: Metrics | null;
    style?: StyleProp<ViewStyle>;
  }

  export interface SafeAreaViewProps extends ViewProps {
    children?: React.ReactNode;
    mode?: 'padding' | 'margin';
    edges?: Edges;
    style?: StyleProp<ViewStyle>;
  }

  export const initialWindowMetrics: Metrics | null;
  export const SafeAreaContext: React.Context<Metrics | null>;
  export const SafeAreaInsetsContext: React.Context<EdgeInsets | null>;
  export const SafeAreaFrameContext: React.Context<Rect | null>;

  export const SafeAreaProvider: React.FC<SafeAreaProviderProps>;
  export const SafeAreaView: React.ComponentType<SafeAreaViewProps>;

  export function useSafeAreaInsets(): EdgeInsets;
  export function useSafeAreaFrame(): Rect;
  export function withSafeAreaInsets<T>(
    WrappedComponent: React.ComponentType<T & { insets: EdgeInsets }>,
  ): React.ComponentType<T>;
}

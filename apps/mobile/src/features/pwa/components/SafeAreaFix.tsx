/** Native (iOS): the system reports correct insets. The web build is SafeAreaFix.web.tsx. */
export function SafeAreaFix({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <>{children}</>;
}

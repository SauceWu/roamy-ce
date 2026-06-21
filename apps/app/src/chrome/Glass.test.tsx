import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

// --- Mock the native glass/blur modules so we can drive each branch deterministically ---
let mockLiquidGlassAvailable = false;
jest.mock('expo-glass-effect', () => ({
  isLiquidGlassAvailable: () => mockLiquidGlassAvailable,
  GlassView: ({ children, testID }: { children?: React.ReactNode; testID?: string }) => {
    const { View } = require('react-native');
    return <View testID={testID ?? 'glass-view'}>{children}</View>;
  },
}));
jest.mock('expo-blur', () => ({
  BlurView: ({ children, testID }: { children?: React.ReactNode; testID?: string }) => {
    const { View } = require('react-native');
    return <View testID={testID ?? 'blur-view'}>{children}</View>;
  },
}));

import { Glass, GLASS_TEST_IDS } from './Glass';

// RNTL v14 `render` is async (concurrent React 19 root) — every case must await it.
describe('Glass chrome (platform + a11y adaptive)', () => {
  beforeEach(() => {
    mockLiquidGlassAvailable = false;
  });

  it('renders the OpaqueChrome floor when reduceTransparency is true (regardless of platform)', async () => {
    mockLiquidGlassAvailable = true; // even if glass is "available", a11y wins
    await render(
      <Glass reduceTransparency>
        <Text>chrome</Text>
      </Glass>,
    );
    // opaque floor present...
    expect(screen.getByTestId(GLASS_TEST_IDS.opaque)).toBeTruthy();
    // ...and NOT the translucent paths
    expect(screen.queryByTestId(GLASS_TEST_IDS.glass)).toBeNull();
    expect(screen.queryByTestId(GLASS_TEST_IDS.blur)).toBeNull();
  });

  it('renders a translucent path (BlurView) by default when blur is supported and a11y is off', async () => {
    await render(
      <Glass reduceTransparency={false}>
        <Text>chrome</Text>
      </Glass>,
    );
    expect(screen.getByTestId(GLASS_TEST_IDS.blur)).toBeTruthy();
    expect(screen.queryByTestId(GLASS_TEST_IDS.opaque)).toBeNull();
  });

  it('the opaque fallback is always a valid render (never null) — children are shown', async () => {
    await render(
      <Glass reduceTransparency>
        <Text>floor-content</Text>
      </Glass>,
    );
    expect(screen.getByText('floor-content')).toBeTruthy();
  });
});

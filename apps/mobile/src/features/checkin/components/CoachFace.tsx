import { StyleSheet, View } from 'react-native';

import { useCoachState } from '@/features/coach/api';
import { CharacterAvatar } from '@/features/coach/components/CharacterAvatar';
import { asAuraTier } from '@/features/coach/insights';
import { useMyProfile } from '@/features/profile/api';

/** Only the halo reaches out of the box, so the coach takes the room of the circle. */
const BOX = 52;
const SIZE = 84;

/** The user's coach saying the reply. Decoration: the words stand next to it. */
export function CoachFace({ sleepy }: { sleepy: boolean }) {
  const profile = useMyProfile();
  const state = useCoachState();
  const character = profile.data?.character === 'mira' ? 'mira' : 'kai';
  return (
    <View aria-hidden style={styles.box}>
      {profile.isLoading || state.isLoading ? null : (
        <CharacterAvatar
          character={character}
          name={profile.data?.character_name ?? undefined}
          mood={sleepy ? 'sleepy' : 'neutral'}
          aura={asAuraTier(state.data?.aura_tier)}
          size={SIZE}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: BOX, height: BOX, alignItems: 'center', justifyContent: 'center' },
});

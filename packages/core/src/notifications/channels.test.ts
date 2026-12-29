import { channelOf, isPushMutable, timerPushOn, withChannel, withTimerPush, type ChannelLists } from './channels';

const none: ChannelLists = { mutedTopics: [], pushMutedTopics: [] };

describe('channelOf', () => {
  it('is push by default', () => {
    expect(channelOf('meal', none)).toBe('push');
  });
  it('is inbox when only push is muted', () => {
    expect(channelOf('meal', { mutedTopics: [], pushMutedTopics: ['meal'] })).toBe('inbox');
  });
  it('is off when the topic is muted, whatever the push list says', () => {
    expect(channelOf('meal', { mutedTopics: ['meal'], pushMutedTopics: ['meal'] })).toBe('off');
    expect(channelOf('water', { mutedTopics: ['meal'], pushMutedTopics: [] })).toBe('push');
  });
});

describe('withChannel', () => {
  it('moves one topic and leaves the others alone', () => {
    const start: ChannelLists = { mutedTopics: ['boss'], pushMutedTopics: ['water', 'rest_timer'] };
    expect(withChannel(start, 'meal', 'inbox')).toEqual({ mutedTopics: ['boss'], pushMutedTopics: ['water', 'rest_timer', 'meal'] });
    expect(withChannel(start, 'meal', 'off')).toEqual({ mutedTopics: ['boss', 'meal'], pushMutedTopics: ['water', 'rest_timer'] });
    expect(withChannel(start, 'water', 'push')).toEqual({ mutedTopics: ['boss'], pushMutedTopics: ['rest_timer'] });
  });
  it('round-trips through every channel', () => {
    for (const channel of ['push', 'inbox', 'off'] as const) {
      expect(channelOf('friends', withChannel(none, 'friends', channel))).toBe(channel);
    }
  });
  it('drops the inbox mark when a topic is switched off, and never duplicates', () => {
    const off = withChannel({ mutedTopics: [], pushMutedTopics: ['weigh'] }, 'weigh', 'off');
    expect(off).toEqual({ mutedTopics: ['weigh'], pushMutedTopics: [] });
    expect(withChannel(off, 'weigh', 'off')).toEqual(off);
    expect(channelOf('weigh', withChannel(off, 'weigh', 'push'))).toBe('push');
  });
});

describe('timer pushes', () => {
  it('are on by default and switch independently of the topics', () => {
    expect(timerPushOn('rest_done', [])).toBe(true);
    const off = withTimerPush(['meal'], 'rest_done', false);
    expect(off).toEqual(['meal', 'rest_timer']);
    expect(timerPushOn('rest_done', off)).toBe(false);
    expect(timerPushOn('focus_done', off)).toBe(true);
    expect(withTimerPush(off, 'rest_done', false)).toEqual(off);
    expect(withTimerPush(off, 'rest_done', true)).toEqual(['meal']);
  });
});

describe('isPushMutable', () => {
  it('accepts topics and timer switches only', () => {
    expect(isPushMutable('achievements')).toBe(true);
    expect(isPushMutable('notes')).toBe(true);
    expect(isPushMutable('focus_timer')).toBe(true);
    expect(isPushMutable('rest_done')).toBe(false);
    expect(isPushMutable('spam')).toBe(false);
  });
});

import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, Button, Switch, SafeAreaView, ScrollView } from 'react-native';
import * as Battery from 'expo-battery';
import AsyncStorage from '@react-native-async-storage/async-storage';

const DISCORD_WEBHOOK_URL = 'https://discord.com/api/webhooks/1528772933026320545/HCDs7ikJZMPtS3bogsQZg_--ERBfCgqZz9jdvV_fPsbWccR91oNEr8qL0KUoSJm4wbZx';
const CONSENT_KEY = 'baopin_discord_consent'; // 'granted' | 'denied'

export default function App() {
  const [batteryLevel, setBatteryLevel] = useState(null);
  const [batteryState, setBatteryState] = useState(null);
  const [loadingConsent, setLoadingConsent] = useState(true);
  const [showConsentScreen, setShowConsentScreen] = useState(false);
  const [discordEnabled, setDiscordEnabled] = useState(false);
  const [lastSentText, setLastSentText] = useState('');

  // Đọc lựa chọn đã lưu khi mở app. Chỉ hiện màn hình xin phép nếu
  // người dùng CHƯA từng chọn gì (lần đầu tiên mở app).
  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(CONSENT_KEY);
        if (saved === 'granted') {
          setDiscordEnabled(true);
          setShowConsentScreen(false);
        } else if (saved === 'denied') {
          setDiscordEnabled(false);
          setShowConsentScreen(false);
        } else {
          // Chưa có lựa chọn nào được lưu -> lần đầu vào app
          setShowConsentScreen(true);
        }
      } catch (e) {
        setShowConsentScreen(true);
      } finally {
        setLoadingConsent(false);
      }
    })();
  }, []);

  // Luôn đọc mức pin để hiển thị trong app, bất kể có gửi Discord hay không
  const readBatteryLocal = async () => {
    const level = await Battery.getBatteryLevelAsync();
    const state = await Battery.getBatteryStateAsync();
    setBatteryLevel(level);
    setBatteryState(state);
    return { level, state };
  };

  const sendWebhook = async (level, state) => {
    try {
      let stateText = 'Không sạc';
      if (state === Battery.BatteryState.CHARGING) {
        stateText = 'Đang sạc';
      } else if (state === Battery.BatteryState.FULL) {
        stateText = 'Đầy pin';
      }

      const percent = Math.round(level * 100);

      const payload = {
        username: 'Battery Bot',
        embeds: [
          {
            title: '🔋 Trạng thái pin điện thoại',
            description: `Thiết bị đang **${stateText}**`,
            color: percent < 20 ? 15158332 : 3066993,
            fields: [{ name: 'Mức pin hiện tại', value: `${percent}%`, inline: true }],
            timestamp: new Date().toISOString(),
          },
        ],
      };

      await fetch(DISCORD_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      setLastSentText(`Đã gửi lúc ${new Date().toLocaleTimeString()}`);
    } catch (error) {
      setLastSentText('Gửi thất bại, thử lại sau.');
    }
  };

  const checkAndMaybeSend = async () => {
    const { level, state } = await readBatteryLocal();
    if (discordEnabled) {
      await sendWebhook(level, state);
    }
  };

  useEffect(() => {
    if (!loadingConsent && !showConsentScreen) {
      checkAndMaybeSend();
    }
  }, [loadingConsent, showConsentScreen, discordEnabled]);

  const handleConsent = async (granted) => {
    try {
      await AsyncStorage.setItem(CONSENT_KEY, granted ? 'granted' : 'denied');
    } catch (e) {
      // Nếu lưu thất bại, vẫn tôn trọng lựa chọn cho phiên hiện tại
    }
    setDiscordEnabled(granted);
    setShowConsentScreen(false);
  };

  const handleToggleDiscord = async (value) => {
    setDiscordEnabled(value);
    try {
      await AsyncStorage.setItem(CONSENT_KEY, value ? 'granted' : 'denied');
    } catch (e) {}
    if (value && batteryLevel !== null && batteryState !== null) {
      await sendWebhook(batteryLevel, batteryState);
    }
  };

  if (loadingConsent) {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.text}>Đang tải...</Text>
      </SafeAreaView>
    );
  }

  // Màn hình xin phép — chỉ hiện đúng 1 lần vào lúc đầu tiên mở app
  if (showConsentScreen) {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.consentScroll}>
          <Text style={styles.title}>Chia sẻ mức pin qua Discord?</Text>
          <Text style={styles.consentBody}>
            App này có thể gửi mức pin và trạng thái sạc của máy đến một kênh
            Discord cố định mỗi khi bạn mở app, để bạn (hoặc người quản lý
            thiết bị) theo dõi từ xa.
          </Text>
          <Text style={styles.consentBody}>
            Nếu bạn không đồng ý, app vẫn hoạt động bình thường và chỉ hiển
            thị mức pin ngay trên màn hình này — không gửi đi đâu cả.
          </Text>
          <Text style={styles.consentBody}>
            Bạn có thể đổi lựa chọn này bất cứ lúc nào trong màn hình chính.
          </Text>
          <View style={styles.consentButtons}>
            <View style={styles.consentButtonWrap}>
              <Button title="Không đồng ý" onPress={() => handleConsent(false)} color="#888" />
            </View>
            <View style={styles.consentButtonWrap}>
              <Button title="Đồng ý" onPress={() => handleConsent(true)} />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Battery Webhook Tool</Text>
      <Text style={styles.text}>
        Mức pin hiện tại: {batteryLevel !== null ? `${Math.round(batteryLevel * 100)}%` : 'Đang cập nhật...'}
      </Text>

      <View style={styles.toggleRow}>
        <Text style={styles.toggleLabel}>Gửi mức pin lên Discord</Text>
        <Switch value={discordEnabled} onValueChange={handleToggleDiscord} />
      </View>

      {discordEnabled ? (
        <Text style={styles.hint}>{lastSentText || 'Sẽ gửi mỗi khi mở app.'}</Text>
      ) : (
        <Text style={styles.hint}>Đang tắt — mức pin chỉ hiện tại đây, không gửi đi đâu.</Text>
      )}

      <View style={{ marginTop: 20 }}>
        <Button title="Kiểm tra lại pin" onPress={checkAndMaybeSend} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    paddingHorizontal: 24,
  },
  consentScroll: {
    justifyContent: 'center',
    paddingVertical: 40,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 15,
    textAlign: 'center',
  },
  text: {
    fontSize: 16,
    marginBottom: 20,
  },
  consentBody: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 14,
    color: '#333',
  },
  consentButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  consentButtonWrap: {
    flex: 1,
    marginHorizontal: 6,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 10,
    paddingHorizontal: 8,
  },
  toggleLabel: {
    fontSize: 16,
    marginRight: 12,
  },
  hint: {
    fontSize: 13,
    color: '#666',
    marginTop: 10,
    textAlign: 'center',
  },
});

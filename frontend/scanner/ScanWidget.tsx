import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import type { BagCode } from './bagCode';
import CodeScanner from './CodeScanner';
import { pickPhoto } from './pickPhoto';

export interface ScanWidgetProps {
  /** Called with the code after the user confirms it in the scanner. */
  onCode: (code: string, details: BagCode) => void;
}

/**
 * Home-screen card with "Take a photo" and "Upload a photo". Either one opens
 * the scanner full screen; it hands back the code once the user confirms it.
 */
export default function ScanWidget({ onCode }: ScanWidgetProps) {
  const [open, setOpen] = useState(false);
  // The scanner session: starts from the camera, or from the photo the user
  // uploaded. `key` gives each session a fresh scanner.
  const [scanner, setScanner] = useState<{ key: number; photoUri?: string } | null>(null);

  function openScanner(photoUri?: string) {
    setScanner({ key: Date.now(), photoUri });
    setOpen(true);
  }

  // Keep the scanner on screen while the modal slides away, then unmount it
  // (which turns the camera off).
  useEffect(() => {
    if (open) return;
    const timer = setTimeout(() => setScanner(null), 400);
    return () => clearTimeout(timer);
  }, [open]);

  async function uploadPhoto() {
    // Opened straight from the button press, since browsers block file pickers otherwise.
    const uri = await pickPhoto();
    if (uri) openScanner(uri);
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Scan your bag</Text>
      <Text style={styles.subtitle}>
        Photograph the code printed next to the date on the front of the bag.
      </Text>

      <View style={styles.buttons}>
        <WidgetButton icon="📷" label="Take a photo" onPress={() => openScanner()} />
        <WidgetButton icon="🖼️" label="Upload a photo" onPress={uploadPhoto} />
      </View>

      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setOpen(false)}
      >
        {scanner && (
          <CodeScanner
            key={scanner.key}
            initialPhotoUri={scanner.photoUri}
            onCode={(code, details) => {
              setOpen(false);
              onCode(code, details);
            }}
            onCancel={() => setOpen(false)}
          />
        )}
      </Modal>
    </View>
  );
}

function WidgetButton({
  icon,
  label,
  onPress,
}: {
  icon: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={onPress}>
      <Text style={styles.buttonIcon}>{icon}</Text>
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    padding: 24,
    borderRadius: 16,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 8,
    marginBottom: 20,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 16,
  },
  buttons: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#D62828',
    backgroundColor: '#FFF8E7',
  },
  buttonIcon: {
    fontSize: 28,
    marginBottom: 6,
  },
  buttonText: {
    color: '#D62828',
    fontSize: 15,
    fontWeight: 'bold',
    textAlign: 'center',
  },
});

import { CameraView, useCameraPermissions } from 'expo-camera';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { type BagCode, pickBagCode } from './bagCode';
import { describeCameraError, findCameraProblem } from './cameraProblem';
import { type FocusArea, type Rect, type Size, guideBoxToPhoto } from './focusArea';
import { pickPhoto } from './pickPhoto';
import { readText } from './readText';

export interface CodeScannerProps {
  /** Called with the code as soon as the scanner reads one. */
  onCode: (code: string, details: BagCode) => void;
  /** Called when the user closes the scanner or chooses to type the code. */
  onCancel: () => void;
  /** Read this photo (e.g. one the user just uploaded) instead of opening the camera. */
  initialPhotoUri?: string;
}

/** `id` of the camera screen on web, used by the CSS rule below. */
const CAMERA_ID = 'code-scanner-camera';

// On web, expo-camera mirrors the preview like a selfie whenever the browser
// doesn't say the camera faces away, which is every laptop and USB webcam. That
// shows the code backwards, so turn the mirroring off. (Photos are never
// mirrored, only the preview.)
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = `#${CAMERA_ID} video { transform: none !important; }`;
  document.head.appendChild(style);
}

/** Where the photo being read came from; decides what "try again" does. */
type PhotoSource = 'camera' | 'upload';

type Stage =
  | { kind: 'camera' }
  | { kind: 'reading'; photoUri: string }
  | { kind: 'notFound'; photoUri: string }
  | { kind: 'error'; message: string; photoUri?: string };

/**
 * Full-screen scanner: shows the camera, takes a photo (or lets the user pick
 * one), reads the text in it, and finds the bag's manufacturing code.
 * Works on Android, iOS and web.
 */
export default function CodeScanner({ onCode, onCancel, initialPhotoUri }: CodeScannerProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [stage, setStage] = useState<Stage>(
    initialPhotoUri ? { kind: 'reading', photoUri: initialPhotoUri } : { kind: 'camera' },
  );
  const [source, setSource] = useState<PhotoSource>(initialPhotoUri ? 'upload' : 'camera');
  const [cameraReady, setCameraReady] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [viewSize, setViewSize] = useState<Size | null>(null);
  // Why the camera didn't turn on after "Allow camera", shown on that screen.
  const [cameraProblem, setCameraProblem] = useState<string | null>(null);
  const [askingForCamera, setAskingForCamera] = useState(false);
  const cameraRef = useRef<CameraView>(null);
  // Bumped whenever a scan starts or is abandoned, so a slow result from an
  // earlier photo can't overwrite what the user is doing now.
  const scanId = useRef(0);

  useEffect(() => {
    if (initialPhotoUri) readCode(initialPhotoUri, 'upload');
    // Only for the photo the scanner was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function readCode(photoUri: string, photoSource: PhotoSource, focus?: FocusArea) {
    const id = ++scanId.current;
    setSource(photoSource);
    setStage({ kind: 'reading', photoUri });
    try {
      const readings: string[] = [];
      for await (const text of readText(photoUri, focus)) {
        if (id !== scanId.current) return;
        readings.push(text);
        if (pickBagCode(readings).votes >= 2) break; // two readings agree: done
      }
      if (id !== scanId.current) return;

      // Use the code most readings agreed on straight away; the app looks it up.
      const { match } = pickBagCode(readings);
      if (match) {
        onCode(match.code, match);
      } else {
        setStage({ kind: 'notFound', photoUri });
      }
    } catch (error) {
      if (id !== scanId.current) return;
      const message =
        error instanceof Error ? error.message : 'Something went wrong reading the photo.';
      setStage({ kind: 'error', photoUri, message });
    }
  }

  async function takePhoto() {
    if (!cameraRef.current || !cameraReady) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 1 });
      if (!photo) return;
      // The part of the photo that was under the guide box (used on web).
      const focus =
        viewSize && photo.width > 0 && photo.height > 0
          ? guideBoxToPhoto(viewSize, guideBoxRect(viewSize), photo)
          : undefined;
      await readCode(photo.uri, 'camera', focus);
    } catch {
      setStage({
        kind: 'error',
        message: "Couldn't take a photo. Try again, or choose a photo instead.",
      });
    }
  }

  async function choosePhoto() {
    const uri = await pickPhoto();
    if (uri) await readCode(uri, 'upload');
  }

  async function allowCamera() {
    setCameraProblem(null);
    setAskingForCamera(true);
    try {
      const response = await requestPermission();
      // When it works, the camera opens. Otherwise say why, instead of showing
      // the same screen again.
      if (!response.granted) setCameraProblem(await findCameraProblem());
    } catch {
      setCameraProblem("Couldn't turn on the camera. You can choose a photo instead.");
    } finally {
      setAskingForCamera(false);
    }
  }

  function scanAgain() {
    scanId.current++;
    setCameraReady(false);
    setStage({ kind: 'camera' });
  }

  function cancel() {
    scanId.current++; // ignore a reading that finishes after the scanner closes
    onCancel();
  }

  // "Try again" repeats whatever the user did last; the other option is offered second.
  const tryAgain = source === 'upload' ? choosePhoto : scanAgain;
  const otherWay =
    source === 'upload'
      ? { label: 'Use the camera', onPress: scanAgain }
      : { label: 'Choose a photo', onPress: choosePhoto };

  if (stage.kind !== 'camera') {
    return (
      <View style={styles.screen}>
        <View style={styles.panel}>
          {stage.photoUri ? (
            <Image source={{ uri: stage.photoUri }} style={styles.photo} resizeMode="contain" />
          ) : null}

          {stage.kind === 'reading' && (
            <>
              <ActivityIndicator size="large" color={RED} />
              <Text style={styles.body}>Processing...</Text>
              <LinkButton label="Cancel" onPress={cancel} />
            </>
          )}

          {stage.kind === 'notFound' && (
            <>
              <Text style={styles.title}>Couldn't read the code</Text>
              <Text style={styles.body}>
                {source === 'upload'
                  ? 'Try a close-up photo where the code fills most of the picture, without glare.'
                  : 'Get close enough that the code fills the box, tilt the bag to get rid of glare, and make sure the code is in focus.'}
              </Text>
              <PrimaryButton label="Try again" onPress={tryAgain} />
              <SecondaryButton {...otherWay} />
              <SecondaryButton label="Type it instead" onPress={cancel} />
            </>
          )}

          {stage.kind === 'error' && (
            <>
              <Text style={styles.title}>Something went wrong</Text>
              <Text style={styles.body}>{stage.message}</Text>
              <PrimaryButton label="Try again" onPress={tryAgain} />
              <SecondaryButton {...otherWay} />
              <SecondaryButton label="Type it instead" onPress={cancel} />
            </>
          )}
        </View>
      </View>
    );
  }

  if (!permission) {
    return (
      <View style={[styles.screen, styles.centered]}>
        <ActivityIndicator size="large" color={RED} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.screen}>
        <View style={styles.panel}>
          <Text style={styles.title}>Scan your chip bag</Text>
          <Text style={styles.body}>
            Chip Origins uses your camera to read the code printed next to the date on your bag.
          </Text>
          {cameraProblem && <Text style={styles.problem}>{cameraProblem}</Text>}
          {permission.canAskAgain ? (
            askingForCamera ? (
              <ActivityIndicator size="large" color={RED} style={styles.spinner} />
            ) : (
              <PrimaryButton label="Allow camera" onPress={allowCamera} />
            )
          ) : (
            <Text style={styles.body}>
              Camera access is turned off. You can turn it on in your{' '}
              {Platform.OS === 'web' ? 'browser' : 'device'} settings.
            </Text>
          )}
          <SecondaryButton label="Choose a photo instead" onPress={choosePhoto} />
          <SecondaryButton label="Cancel" onPress={cancel} />
        </View>
      </View>
    );
  }

  const box = viewSize ? guideBoxRect(viewSize) : null;

  return (
    <View
      // A key makes this a new element rather than reusing the spinner's. On
      // web, onLayout only works on an element that had it from the start.
      key="camera"
      nativeID={CAMERA_ID}
      style={styles.cameraScreen}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setViewSize({ width, height });
      }}
    >
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torchOn}
        onCameraReady={() => setCameraReady(true)}
        onMountError={(error) => setStage({ kind: 'error', message: describeCameraError(error) })}
      />

      {box && (
        <>
          <Text style={[styles.hint, { top: box.y - HINT_GAP }]}>
            Fit the code printed by the date inside the box
          </Text>
          <View
            style={[
              styles.guideBox,
              { left: box.x, top: box.y, width: box.width, height: box.height },
            ]}
          />
        </>
      )}

      <View style={styles.overlay}>
        <View style={styles.topBar}>
          <OverlayButton label="Cancel" onPress={cancel} />
          {Platform.OS !== 'web' && (
            <OverlayButton
              label={torchOn ? 'Light off' : 'Light on'}
              onPress={() => setTorchOn((on) => !on)}
            />
          )}
        </View>

        <View style={styles.bottomBar}>
          <View style={styles.bottomSide}>
            <OverlayButton label="Choose photo" onPress={choosePhoto} />
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Take photo"
            style={[styles.shutter, !cameraReady && styles.disabled]}
            onPress={takePhoto}
            disabled={!cameraReady}
          >
            <View style={styles.shutterInner} />
          </TouchableOpacity>
          <View style={styles.bottomSide} />
        </View>
      </View>
    </View>
  );
}

function PrimaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button" style={styles.primaryButton} onPress={onPress}>
      <Text style={styles.primaryButtonText}>{label}</Text>
    </TouchableOpacity>
  );
}

function SecondaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={onPress}>
      <Text style={styles.secondaryButtonText}>{label}</Text>
    </TouchableOpacity>
  );
}

function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button" style={styles.linkButton} onPress={onPress}>
      <Text style={styles.linkButtonText}>{label}</Text>
    </TouchableOpacity>
  );
}

function OverlayButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity accessibilityRole="button" style={styles.overlayButton} onPress={onPress}>
      <Text style={styles.overlayButtonText}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Where the guide box sits: centered, 85% of the width (at most 420 px), 140 px tall. */
function guideBoxRect(view: Size): Rect {
  const width = Math.min(view.width * 0.85, 420);
  const height = 140;
  return { x: (view.width - width) / 2, y: (view.height - height) / 2, width, height };
}

const RED = '#D62828';
const TOP_INSET = Platform.select({ ios: 54, default: 16 });
/** Space between the top of the hint text and the top of the guide box. */
const HINT_GAP = 48;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFF8E7',
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  photo: {
    width: '100%',
    height: 220,
    borderRadius: 12,
    backgroundColor: '#000',
    marginBottom: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#B22222',
    textAlign: 'center',
  },
  body: {
    fontSize: 15,
    color: '#555',
    textAlign: 'center',
    lineHeight: 21,
  },
  problem: {
    fontSize: 15,
    color: '#B22222',
    textAlign: 'center',
    lineHeight: 21,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#FDECEA',
  },
  spinner: {
    marginVertical: 12,
  },
  primaryButton: {
    backgroundColor: RED,
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: 'bold',
  },
  secondaryButton: {
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DDD',
    backgroundColor: '#FFFFFF',
  },
  secondaryButtonText: {
    color: '#333',
    fontSize: 16,
    fontWeight: '600',
  },
  linkButton: {
    padding: 10,
    alignItems: 'center',
  },
  linkButtonText: {
    color: '#777',
    fontSize: 15,
    textDecorationLine: 'underline',
  },
  cameraScreen: {
    flex: 1,
    backgroundColor: '#000',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'space-between',
    pointerEvents: 'box-none',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: TOP_INSET,
    paddingHorizontal: 16,
  },
  hint: {
    position: 'absolute',
    left: 24,
    right: 24,
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowRadius: 4,
    pointerEvents: 'none',
  },
  guideBox: {
    position: 'absolute',
    borderWidth: 3,
    borderColor: '#FFF',
    borderRadius: 14,
    pointerEvents: 'none',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 40,
    paddingHorizontal: 16,
  },
  bottomSide: {
    flex: 1,
    alignItems: 'center',
  },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFF',
  },
  disabled: {
    opacity: 0.4,
  },
  overlayButton: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  overlayButtonText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '600',
  },
});

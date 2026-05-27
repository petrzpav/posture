import * as tf from '@tensorflow/tfjs';
import * as poseDetection from '@tensorflow-models/pose-detection';
import '@tensorflow/tfjs-backend-webgl';
import '@tensorflow/tfjs-backend-cpu';

export const loadModel = async () => {
  await tf.ready();
  const detectorConfig = {
    architecture: 'MobileNetV1',
    outputStride: 16,
    inputResolution: { width: 640, height: 480 },
    multiplier: 0.75
  };
  const detector = await poseDetection.createDetector(
    poseDetection.SupportedModels.PoseNet,
    detectorConfig as any
  );
  return detector;
};


export const extractMetrics = (pose: poseDetection.Pose): { neckAngle: number } | null => {
  if (!pose.keypoints) return null;
  
  const leftEar = pose.keypoints.find(k => k.name === 'left_ear');
  const rightEar = pose.keypoints.find(k => k.name === 'right_ear');
  const leftShoulder = pose.keypoints.find(k => k.name === 'left_shoulder');
  const rightShoulder = pose.keypoints.find(k => k.name === 'right_shoulder');
  
  const minConfidence = 0.3;

  const leftConfidence = Math.min(leftEar?.score || 0, leftShoulder?.score || 0);
  const rightConfidence = Math.min(rightEar?.score || 0, rightShoulder?.score || 0);

  if (leftConfidence < minConfidence && rightConfidence < minConfidence) {
    return null;
  }

  // Prefer the side with higher detection confidence
  const useLeft = leftConfidence > rightConfidence;
  
  const ear = useLeft ? leftEar! : rightEar!;
  const shoulder = useLeft ? leftShoulder! : rightShoulder!;

  const dx = ear.x - shoulder.x;
  const dy = Math.abs(shoulder.y - ear.y); 
  
  if (dy < 10) return null; // Avoid near-zero division

  // Calculate forward angle from vertical (0 = perfect alignment)
  const neckAngle = Math.abs(Math.atan2(dx, dy) * (180 / Math.PI));

  return { neckAngle };
};

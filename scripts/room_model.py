"""Makes site/models/room.tflite, which says what each part of a room is: wall, floor, ceiling and so on.

It starts from Google's DeepLab model (MobileNetV2, Apache-2.0, trained on ADE20K):
http://download.tensorflow.org/models/deeplabv3_mnv2_ade20k_train_2018_12_03.tar.gz
Unpack that into an empty folder, then: python scripts/room_model.py that/folder/*/frozen_inference_graph.pb
Needs tensorflow and mediapipe. The picture is made 257 dots wide, and the 150 kinds of thing are added up into nine.
"""
import sys
import numpy as np
import tensorflow as tf
from mediapipe.tasks.python.metadata.metadata_writers import image_segmenter, metadata_writer

SIZE = 257
KINDS = {  # numbers of the ADE20K classes; everything else is 'stuff'
    'wall': [1, 2, 15, 26, 33, 39, 43, 49, 59, 64, 80, 85, 96, 19],
    'floor': [4, 7, 10, 12, 14, 22, 27, 29, 30, 47, 53, 54, 55, 60, 61, 92, 95, 102, 110, 122, 129, 141],
    'ceiling': [6, 87, 107],
    'open': [3, 9, 17, 69],
    'stuff': [],
    'picture': [23, 28, 75, 90, 101, 131, 142, 144, 44, 145],
    'plant': [5, 18, 67, 73],
    'lamp': [37, 83, 86, 88, 135, 137],
    'person': [13, 93, 127],
}

graph = tf.compat.v1.GraphDef()
graph.ParseFromString(open(sys.argv[1], 'rb').read())
small, large = (SIZE - 1) // 8 + 1, (SIZE - 1) // 4 + 1
for n in graph.node:  # the model was made for bigger pictures
    n.attr.pop('_output_shapes', None)
    if n.name == 'AvgPool2D/AvgPool':
        del n.attr['ksize'].list.i[:]
        n.attr['ksize'].list.i.extend([1, small, small, 1])
    side = small if n.name == 'ResizeBilinear/size' else large if n.name.startswith('decoder/ResizeBilinear') and n.name.endswith('/size') else 0
    if side:
        n.attr['value'].tensor.CopyFrom(tf.make_tensor_proto(np.array([side, side], np.int32)))

add = np.zeros((151, len(KINDS)), np.float32)
for i, classes in enumerate(KINDS.values()):
    add[classes, i] = 1
add[1:][~add[1:].any(1), list(KINDS).index('stuff')] = 1

with tf.Graph().as_default():
    x = tf.compat.v1.placeholder(tf.float32, [1, SIZE, SIZE, 3], 'input')
    y, = tf.import_graph_def(graph, input_map={'sub_7:0': x}, return_elements=['logits/semantic/BiasAdd:0'])
    if y.shape[-1] == 150:
        sure = tf.nn.softmax(y)
        add = add[1:]
    else:  # the first class means nothing at all
        sure = tf.nn.softmax(y + np.array([-30] + [0] * 150, np.float32))
    out = tf.nn.conv2d(sure, add[None, None], 1, 'VALID', name='kinds')
    with tf.compat.v1.Session() as s:
        c = tf.compat.v1.lite.TFLiteConverter.from_session(s, [x], [out])
        c.optimizations = [tf.lite.Optimize.DEFAULT]
        c.target_spec.supported_types = [tf.float16]
        model = c.convert()

names = metadata_writer.Labels().add(list(KINDS))
done, _ = image_segmenter.MetadataWriter.create(bytearray(model), [127.5], [127.5], names, image_segmenter.Activation.NONE).populate()
open('site/models/room.tflite', 'wb').write(done)
print(len(done), 'bytes')

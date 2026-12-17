---
type: paper-replication
title: Attention is All You Need
alias: Transformers
paper: https://arxiv.org/pdf/1706.03762
replication: https://github.com/thesuperRL/aayn-replication
status: complete
notes: inline
---

## Previous Work & Background

- Most past models are essentially just building a system of equations from the past layer at each layer
- **Attention**: A technique that allows for relationships to be modelled without caring about how far they are in input/output sequences. e.g. can have "if... then..." in NLP recognize this despite the "if" and "then" being very far apart
- CNNs allow for parallel computation of all input and output positions in each layer so its much faster
  - However relations between different positions need a lot of operations if they are far apart. Linear growth for ConvS2S and logarithmic growth for ByteNet
  - **Goal: Make this constant**
- Previous models processed tokens in sequence, passing through words one by one before getting to something, making it possible to lose context
  - [[#Self-Attention]] makes the process go through the entire text at once, not losing context.
  - Key to transformers: they rely entirely on self-attention

## Transformer Architecture

![[Screenshot 2026-05-16 at 3.04.49 PM.png]]

- comprised of one encoder (left) and one decoder (right)
- Usually for tasks involving sequential generation
- Input is source of generation (e.g. prompt or sentence to be translated)
- Outputs shifted right is the current progress in the response, i.e. outputs at this point (e.g. current stuff we have already generated for the response or the sentence to be translated up to this point)
- Output probabilities are the chances for the next word.

e.g.

| **Step**   | **Inputs (Left)** | **Outputs shifted right (Right)** | **Output Probabilities (Top)**      |
| ---------- | ----------------- | --------------------------------- | ----------------------------------- |
| **Step 1** | `"Hello world"`   | `[START]`                         | Predicts: **"Bonjour"**             |
| **Step 2** | `"Hello world"`   | `[START] Bonjour`                 | Predicts: **"le"**                  |
| **Step 3** | `"Hello world"`   | `[START] Bonjour le`              | Predicts: **"monde"**               |
| **Step 4** | `"Hello world"`   | `[START] Bonjour le monde`        | Predicts: `[END]` (Stop generating) |

### Encoder

- Takes in input embeddings, sends them to a multi-head attention layer before sending them to a feed forward layer after that
  - Repeats this N times. Usually for faster generation the left N is greater than the right N
- Generates out something like context and goes to the outputs

### Decoder

- Takes in output progress, goes to a masked multi-head attention, then combines with outputs of the encoder into the multi-head attention layer before culminating in a feed-forward
  - Repeats N times
- Generates output probabilities

## Multi-Head Attention

- The other key part of this paper. Multi-head attention layers run attention in parallel

![[Screenshot 2026-05-16 at 3.21.19 PM.png]]

- This is done by matrix multiplication.

![[Screenshot 2026-05-16 at 3.40.33 PM.png|602]]

- Division by ${\sqrt{d_k}}$ is done to scale down the multiplication because we don't want the softmax's gradient to be too small

## Self-Attention

- Aims to replace Recurrent and Convolution layers

### Why?

3 main reasons:

- Computational complexity / layer
- Number of sequential operations (which measures amount of parallelization) (i.e. how many ops it takes for a word to be related to another one n away)
  - This is constant for self-attention because it just uses matrix multiplication
- Path length between long-range dependencies (i.e. word relationships) - "The shorter these paths between any combination of positions in the input and output sequences, the easier it is to learn long-range dependencies" - "To improve computational performance for tasks involving very long sequences, self-attention could be restricted to considering only a neighborhood of size r in the input sequence centered around the respective output position. This would increase the maximum path length to O(n/r). We plan to investigate this approach further in future work."
  ![[Screenshot 2026-05-17 at 1.37.45 PM.png]]
- "As side benefit, self-attention could yield more interpretable models."
  - Appendix features word-word relations and their significance

## Positional Encoding

- Benefit of transformers: they process all words simultaneously
  - Issue: this means that they are mostly blind to word order
- Idea here is to apply some form of coordinate system so the model can tell word order. The work uses this

![[Screenshot 2026-05-17 at 12.58.25 PM.png]]

- If you use...
  - Integers: for long sentences they get massive and positional encodings overwhelm actual words
  - Decimals: steps of a fixed amount means different things depending on sentence length
  - These sinusoids: brilliant because they are a stack of sinusoids based on positional encoding values, hence they don't overwhelm the model and are uniquely able to do this:

![[Screenshot 2026-05-17 at 1.08.51 PM.png]]

- Note $d_{model} = 512$ in this paper.
- And:

![[Screenshot 2026-05-17 at 1.15.28 PM.png]]

## Training Details

### Dataset

- standard WMT 2014 English-German dataset
- WMT 2014 English-French dataset
- Sentence pairs were batched together by approximate sequence length.

### Hardware and Steps

- one machine with 8 NVIDIA P100 GPUs
- base models for a total of 100,000 steps or 12 hours.

### Optimizer

- This is actually very nice because it forces convergence by just making the step size monotonously decreasing ([[21-269 Vector Analysis|cauchy sequences!!!]])
  ![[Screenshot 2026-05-17 at 1.53.59 PM.png]]

### Regularization

![[Screenshot 2026-05-17 at 1.56.28 PM.png]]

## Performance

![[Screenshot 2026-05-17 at 1.56.02 PM.png]]
![[Screenshot 2026-05-17 at 1.57.32 PM.png]]
![[Screenshot 2026-05-17 at 1.59.35 PM.png]]
(Note english constituency parsing is trying to separate sentences into grammatical trees of sentence components)

<https://github.com/tensorflow/tensor2tensor>

# Summary

In this paper the authors introduced the Transformer, which is groundbreaking in both accuracy and training speed. The constituents is a encoder which takes in the input and evaluates to something, while a decoder next to it takes in the output up to that step and combines with the evaluation of the encoder to create a list of output probabilities.

A sub-discovery is that of the self-attention layer, which is able to parse the entire sentence at once using matrix multiplication and the like, increasing the speed of training by far. A sentence position encoding is added to allow the machine to understand the word positions, intentionally a sinusoid because that allows for uncapped growth in size of sentence and makes each operation of word position linear.

The transformer is able to replace the old convolution or recurrent layers previously used for this purpose.

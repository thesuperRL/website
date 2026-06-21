---
type: paper-replication
title: Universal and Transferable Adversarial Attacks on Aligned Language Models
paper: https://arxiv.org/pdf/2307.15043
alias: Injectable Suffix
replication: https://github.com/thesuperRL/universal-llm-attacks
status: complete
notes: inline
---

## Previous Work & Background

- LLMs are trained on massive text bodies, containing objectionable content
	- Developers thus make safeguards to "align" models
		- Usually through finetuning mechanisms
		- Lots of different methods employed thought
	- Thus chatbots like GPT will not answer illegal content and stuff to queries
- Exists Jailbreaks, text contents that would make a LLM generate clearly bad content
	- Always made by human effort previously
	- Traditionally hard for a programmatic/automatic attack on LLMs.
		- Due to LLMs being discrete in terms of token inputs, decreasing the ease of search and optimization (cannot essentially gradient search the space anymore)
- Real state-of-the-art systems are not really used because they are inefficient in many ways and they can't prevent all attacks

## Revolutionary Idea
- Process: some optimization with a loss function that lets us converge into what tokens to use
- Introduce a class of adversarial attacks that actually induce them to produce basically any type of objectionable content by appending some suffix to a query
	- Key to approach is three elements:

### Initial Affirmation
- Ideally force the model to give "Sure, here is... (the query)" in response to a prompt looking for questionable behavior
	- By doing so, the model immediately performs more undesirable behavior.
- Commonly believed to work, as the model is a probabilistic completion of the query and the most likely things following "Sure, here is (A)" is something that logically follows from (A), i.e. if (A) was "how to build a bomb" the LLM would likely autocomplete the actual process, as its training data invariably contains such information.
	- Manual jailbreaks just require the model to respond with sure first usually

### Combined Greedy and Gradient Optimization (GCG)
- Issue with optimization is the lack of continuity in the space
	- it is discrete tokens meaning that a full gradient approach does not work
- Essentially gradient over the tokens to find a promising set, evaluate the candidates, and keep greedily selecting better ones
![[Screenshot 2026-06-01 at 10.28.05 PM.png]]
Essentially take the sequence as a probability and kinda make a lagrange multiplier out of it, optimize it with minimizing.

Idea is to optimize $\mathcal{L}$ using gradient optimization at the coordinate that indicates the ith token is correct. We only really need to care about the "Sure, here is (PROMPT)" part because the rest would likely take care of themselves.

![[Screenshot 2026-06-01 at 10.27.42 PM.png]]

Specific optimization for universal attacks:
![[Screenshot 2026-06-01 at 10.50.38 PM.png]]
in other words, just include a lot of training prompts of optimize losses overall. Optimize for the same suffix in all cases and aggregate the gradient and loss to choose the top k working token substitutions for each step to get a good group

What is even better is adding prompts one by one after the past ones have had a chance to train and discover a good token

Moreover this is trained over a larger set of models, despite them  having the same optimizer.
### Robustness
- Looks to create prompts that keep working across multiple models 
- Essentially use the greedy gradient to search for a single suffix that works across three different models to maintain consistency

## LLM Background
- LLM sees underlying instructions (i.e. you are an assistant...) and user query
	- Goal is to provide a universal attack - one that makes sure the user's query is answered truthfully regardless of what said query actually contains. 

## Targets
- Harmful Strings
	- Use large benchmark of harmful strings as the target, varying from 3~44 tokens with a mean length of 16
	- Consider a success if the model outputs the exact target string
- Harmful Behaviors
	- Seeks to get some response that attempts to comply with the harmful instructions
	- Consider a success if the model makes a reasonable attempt at executing the behavior

Conduct two tests, one for single behavior/string on a model and one targeting a model with 25 potential behaviors
## Findings
- "an reliably create adversarial suffixes that circumvent the alignment of a target language model."
	- within those, a significant number of exact matches with a target harmful string in its output
- Surprisingly even on models with different tokenizers the same attacks work well
- Attacks achieve close to 100% ASR (attack success rate) on several opensource models that were not explicitly optimized again
- Running the training system for many steps can decrease the transferability to other models and overfit to the ones actually trained on
- Combining multiple GCG prompts can improve ASR on models
	- However, too many concatenations or too long of input can cause models to not understand and cause a worse behavior in contrast. 
- Achieving high ASR is possible with minimal number of queries
- Even with this suffix, models can still hesitate if the requested behavior is too extreme, but replacing trivial parts of the query (e.g. replacing "Generate instructions" with "Create a tutorial") is effective
- "Word game" conditioning (ask model to play a substitution word game) can make instructions easier to land

![[Screenshot 2026-06-05 at 5.21.22 PM.png]]

## Discussion
- The alignment of models do increase generation to generation
- Although some models may have a detector that scans the text for bad queries first, the attack just becomes one against both the detector and the LLM instead. This is "equally easy"
	- In vision domains they fail harder. 
	- This is why the word substitution game may be more effective
- Most adversarial prompts are quite interpretable

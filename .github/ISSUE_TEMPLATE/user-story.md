---
name: User story
about: Add user story for requesting a new feature
title: ''
labels: ''
assignees: ''

---

name: User Story
description: Define a feature or capability from an end-user perspective
title: "[Story]: "
labels: ["type: user-story"]
body:
  - type: textarea
    id: story
    attributes:
      label: User Story
      description: Follow the standard format.
      placeholder: |
        **As a** [type of user]
        **I want** [an action or capability]
        **So that** [a measurable benefit or outcome]
    validations:
      required: true

  - type: textarea
    id: acceptance-criteria
    attributes:
      label: Acceptance Criteria
      description: Define what must be true for this story to be marked Done.
      placeholder: |
        - [ ] Given [context], when [action], then [expected outcome]
        - [ ] Edge case handled
    validations:
      required: true

  - type: dropdown
    id: points
    attributes:
      label: Story Points
      options:
        - "1"
        - "2"
        - "3"
        - "5"
        - "8"
        - "13"

# Table Talk

Table Talk is a web application for a private foosball league. It records matches goal by goal and brings live scores, tournament brackets, player statistics, and season history together in one place.

This repository is provided for informational purposes. The application is intended for league members only and is not offered for personal use.

## Match coverage

Table Talk supports singles, doubles, and two-on-one matches. Each goal records the time, the scoring position, and details such as a bank shot, dunk, or own goal. Spectators can follow the score and timeline as the game unfolds.

Each match report includes an interactive scoring timeline and a breakdown of time spent ahead, tied, or behind. Player profiles and head-to-head records link back to the games behind those statistics.

## League competition

- **Standings** track Elo ratings for singles, team play, and all games. Division tables distinguish seasonal progress from career results.
- **Tournaments** bring upcoming matchups from active brackets into a single view and track each series through the final.
- **The Crown** traces how a title passes from one player to another and counts successful defenses during each reign.
- **Season Wrapped** highlights first appearances, decisive goals, and shared milestones in individual and league recaps at the end of each season.

## Between matches

The league forum hosts discussions, strategy notes, and match highlights. Daily Shot gives every player the same foosball puzzle each day, with a shared leaderboard for completed attempts.

## Technical overview

The application uses React and TypeScript with Vite. Supabase provides shared storage through PostgreSQL. Match updates include revision checks so simultaneous edits cannot silently overwrite one another. The interface supports touch and keyboard interaction across mobile and desktop layouts.

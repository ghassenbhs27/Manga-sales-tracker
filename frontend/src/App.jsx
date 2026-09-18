import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import HomePage from "./pages/HomePage.jsx";
import WeekPage from "./pages/WeekPage.jsx";
import SeriesPage from "./pages/SeriesPage.jsx";
import VolumePage from "./pages/VolumePage.jsx";
import LeaderboardsPage from "./pages/LeaderboardsPage.jsx";
import ComparePage from "./pages/ComparePage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import StatsPage from "./pages/StatsPage.jsx";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/weeks/:weekId" element={<WeekPage />} />
        <Route path="/series/:seriesId" element={<SeriesPage />} />
        <Route path="/volumes/:volumeId" element={<VolumePage />} />
        <Route path="/leaderboards" element={<LeaderboardsPage />} />
        <Route path="/compare/:type" element={<ComparePage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

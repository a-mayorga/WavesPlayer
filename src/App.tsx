// src/App.tsx
import { AppLayout } from '@/components/layout/AppLayout';
import Home from '@/features/Home';
import { ThemeProvider } from './components/providers/ThemeProvider';
import { Route, Routes } from 'react-router-dom';
import { RootLayout } from './components/layout/RootLayout';

export default function App() {
	return (
		<ThemeProvider defaultTheme="dark" storageKey="vite-ui-theme">
			<Routes>
				<Route element={<RootLayout />}>
					<Route element={<AppLayout />}>
						<Route path="/" element={<Home />} />
					</Route>
				</Route>
			</Routes>
		</ThemeProvider>
	);
}

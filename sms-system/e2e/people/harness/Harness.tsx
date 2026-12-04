import { MemoryRouter } from "react-router-dom";
import { NextStepProvider, NextStepReact, NextStepViewport } from "nextstepjs";
import { useReactRouterAdapter } from "nextstepjs/adapters/react-router";
import PeopleFilterBar from "../../../src/components/PeopleFilterBar";
import AddPersonLink from "../../../src/components/AddPersonLink";
import FilterSelect from "../../../src/components/FilterSelect";
import TourButton from "../../../src/components/TourButton";
import TourCard from "../../../src/components/TourCard";
import { SidebarContext } from "../../../src/lib/SidebarContext";
import { usePeopleListFilters } from "../../../src/hooks/usePeopleListFilters";
import {
  PEOPLE_TOURS,
  peopleTourSteps,
  rowTourId,
} from "../../../src/lib/peopleTourSteps";
import { ALL } from "../../../src/lib/listFilters";

// A Teachers-shaped list as an admin sees it: search, a Subject dropdown, Gender, Signed in, the letter chips, the
// count, the first row and the "+" link, with the real Teachers tour. 30 made-up people over two pages, some with no
// gender recorded and one whose name starts with a digit (#). No Firebase: nothing is read or written.

type Row = {
  id: string;
  name: string;
  firstName: string;
  gender?: string | null;
  mustChangePassword?: boolean;
  subject: string;
};

const FIRST = [
  "Ava",
  "Ben",
  "Cara",
  "Dev",
  "Ella",
  "Femi",
  "Gus",
  "Hana",
  "Ivy",
  "Jon",
  "Kai",
  "Lena",
  "Moe",
  "Nia",
  "Oli",
];
const LAST = ["Brown", "Clarke", "Davis"];
const ROWS: Row[] = FIRST.flatMap((first, i) =>
  LAST.slice(0, 2).map((last, j) => ({
    id: `t${i}-${j}`,
    firstName: first,
    name: `${first} ${last}`,
    gender: (i + j) % 3 === 0 ? null : (i + j) % 3 === 1 ? "Female" : "Male",
    mustChangePassword: i % 4 === 0 ? undefined : (i + j) % 2 === 0,
    subject: j === 0 ? "maths" : "english",
  })),
);
ROWS[0] = { ...ROWS[0], id: "t-digit", name: "3rd Year Rep", firstName: "3rd" };

const SUBJECTS = [
  { value: "maths", label: "Maths" },
  { value: "english", label: "English" },
];

function List() {
  const list = usePeopleListFilters<Row>({
    page: "teachers",
    rows: ROWS,
    show: { gender: true, signIn: true, letters: true },
    extra: {
      key: "subject",
      validIds: ["maths", "english"],
      apply: (rows, choice) =>
        choice === ALL ? rows : rows.filter((r) => r.subject === choice),
    },
  });
  const { paginatedData } = list;
  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded-md m-4">
      <PeopleFilterBar
        list={list}
        heading="All Teachers"
        singular="teacher"
        plural="teachers"
        loading={false}
        show={{ gender: true, signIn: true, letters: true }}
        tour={
          paginatedData.length > 0 && (
            <TourButton tour={PEOPLE_TOURS.teachers} />
          )
        }
        extra={
          <FilterSelect
            label="Subject"
            allLabel="All subjects"
            options={SUBJECTS}
            value={list.extra}
            onChange={list.setExtra}
          />
        }
        action={
          <AddPersonLink
            state={{ initialRole: "regular_teacher" }}
            label="Add new teacher"
          />
        }
      />
      <table className="w-full mt-4 text-sm">
        <thead>
          <tr className="text-left">
            <th>Name</th>
            <th className="hidden md:table-cell">Gender</th>
          </tr>
        </thead>
        <tbody>
          {paginatedData.map((r) => (
            <tr
              key={r.id}
              id={rowTourId(r.id, paginatedData)}
              className="border-b border-gray-200 dark:border-gray-700"
            >
              <td className="p-4">{r.name}</td>
              <td className="hidden md:table-cell">{r.gender || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Harness() {
  return (
    <MemoryRouter>
      <SidebarContext.Provider
        value={{
          collapsed: false,
          toggleSidebar: () => {},
          collapseForTour: () => {},
        }}
      >
        <NextStepProvider>
          <NextStepReact
            steps={[
              {
                tour: PEOPLE_TOURS.teachers,
                steps: peopleTourSteps("teachers", "institution_admin"),
              },
            ]}
            cardComponent={TourCard}
            navigationAdapter={useReactRouterAdapter}
          >
            <div className="h-screen flex flex-col bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100">
              {/* As in the dashboard layout: the scrolling main area holds the tour's viewport. */}
              <main className="min-w-0 flex-1 overflow-auto">
                <NextStepViewport id="main-viewport">
                  <List />
                </NextStepViewport>
              </main>
            </div>
          </NextStepReact>
        </NextStepProvider>
      </SidebarContext.Provider>
    </MemoryRouter>
  );
}
